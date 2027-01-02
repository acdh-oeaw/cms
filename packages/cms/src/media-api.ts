import * as v from "valibot";

import { createErrorResponse } from "./api-errors.ts";
import type { Session } from "./auth/sessions.ts";
import type { Cms } from "./cms.ts";
import { LimiterFullError } from "./concurrency.ts";
import { parseBody, toErrorResponse } from "./entry-api.ts";
import { type MediaEntryData, mediaCollectionName } from "./shared/media-collection.ts";
import { isRasterImage, isShownInBrowser } from "./shared/content-types.ts";
import { parseRange } from "./media/range.ts";
import type { MediaUploadError } from "./media/service.ts";
import {
	type ImageVariant,
	type ImageVariantOptions,
	parseImageRequest,
} from "./media/transform.ts";
import type { RequestContext } from "./request.ts";
import { EntryIdSchema } from "./schema/index.ts";
import { resolvePublished } from "./storage/types.ts";
import { getMediaOption } from "./summaries.ts";

function toUploadErrorResponse(cms: Cms, error: MediaUploadError): Response {
	return createErrorResponse(
		error.code === "file-too-large"
			? { code: error.code, maxSize: cms.maxUploadSize }
			: { code: error.code },
		{ status: 422 },
	);
}

const CreateUploadBodySchema = v.object({
	filename: v.pipe(v.string(), v.maxLength(200)),
	contentType: v.string(),
	size: v.number(),
	hash: v.optional(v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/))),
	allowDuplicate: v.optional(v.boolean()),
});

/** Starts an upload: responds with where to `PUT` the file - directly to s3, or to `receiveUpload()`. */
export async function createUpload(
	cms: Cms,
	context: RequestContext,
	params: { session: Session },
): Promise<Response> {
	const body = await parseBody(context.request, CreateUploadBodySchema);

	if ("response" in body) {
		return body.response;
	}

	const result = await cms.getMedia().createUpload({ ...body.data, actor: params.session });

	if (result.isOk()) {
		return Response.json(result.value);
	}

	if (result.error._tag === "MediaFileExistsError") {
		const file = await getMediaOption(cms, result.error.id, await resolvePublished(cms.storage));

		/** Without it, someone just deleted the entry. */
		return file != null
			? createErrorResponse({ code: "file-exists", file }, { status: 409 })
			: createErrorResponse({ code: "try-again" }, { status: 409 });
	}

	return toUploadErrorResponse(cms, result.error);
}

/** Receives the file of an upload through the server, for asset storages without direct uploads. */
export async function receiveUpload(
	cms: Cms,
	context: RequestContext,
	params: { token: string; session: Session },
): Promise<Response> {
	const length = Number(context.request.headers.get("content-length") ?? Number.NaN);

	/** Checked before reading the body, which would otherwise be buffered in full. */
	if (!Number.isInteger(length) || length > cms.maxUploadSize) {
		return createErrorResponse(
			{ code: "file-too-large", maxSize: cms.maxUploadSize },
			{ status: 413 },
		);
	}

	const result = await cms.getMedia().receiveUpload({
		token: params.token,
		content: new Uint8Array(await context.request.arrayBuffer()),
		actor: params.session,
	});

	return result.isOk()
		? new Response(null, { status: 204 })
		: toUploadErrorResponse(cms, result.error);
}

const CompleteUploadBodySchema = v.object({
	token: v.string(),
	width: v.optional(v.pipe(v.number(), v.minValue(1))),
	height: v.optional(v.pipe(v.number(), v.minValue(1))),
});

/** Completes an upload: creates the media entry for the uploaded file. Responds with the new media option. */
export async function completeUpload(
	cms: Cms,
	context: RequestContext,
	params: { session: Session },
): Promise<Response> {
	const body = await parseBody(context.request, CompleteUploadBodySchema);

	if ("response" in body) {
		return body.response;
	}

	const result = await cms.getMedia().complete({ ...body.data, actor: params.session });

	if (result.isErr()) {
		return result.error._tag === "MediaUploadError"
			? toUploadErrorResponse(cms, result.error)
			: toErrorResponse(result.error);
	}

	await cms.invalidate(context.invalidate, result.value.paths);

	return Response.json(await getMediaOption(cms, result.value.id, result.value.revision), {
		status: 201,
	});
}

/**
 * Serves uploaded files - and resized and converted variants of raster images, requested with query parameters, see
 * `createTransformLoader()`. Ids are never reused, and files never replaced, so responses can be cached forever - by
 * browsers, a cdn, and imgproxy. The server itself caches variants, see `createImageTransformer()`, and files from the
 * content storage, as far as that does, see `createGitHubStorage()`.
 */
export async function serveFile(
	cms: Cms,
	context: Pick<RequestContext, "url">,
	params: {
		id: string;
		file: string;
		/** The `Range` header, which browsers send to play audio, and video. Not supported for variants of images. */
		range?: string | null;
	},
): Promise<Response> {
	const { id, file, range: rangeHeader = null } = params;

	if (!v.is(EntryIdSchema, id)) {
		return new Response(null, { status: 404 });
	}

	const { transform } = cms.images;
	let variantOptions: ImageVariantOptions | undefined;

	if (transform != null) {
		const request = parseImageRequest(context.url.searchParams, transform.config);

		if (request.isErr()) {
			return Response.json({ message: request.error.message }, { status: 400 });
		}

		variantOptions = request.value;
	}

	const revision = await resolvePublished(cms.storage);
	const data = (await cms.storage.read(
		revision,
		`${cms.config.collections[mediaCollectionName]!.path}/${id}`,
	)) as MediaEntryData | undefined;

	if (data == null || data.key.slice(data.key.lastIndexOf("/") + 1) !== file) {
		return new Response(null, { status: 404 });
	}

	const asset = cms.assets[data.storage];
	const headers = {
		"cache-control": "public, max-age=31536000, immutable",
		"x-content-type-options": "nosniff",
	};

	if (transform != null && variantOptions != null) {
		if (!isRasterImage(data.contentType)) {
			return Response.json({ message: "This file has no variants." }, { status: 400 });
		}

		let variant: ImageVariant | undefined;

		try {
			variant = await transform.transformer.get(`${id}/${file}`, variantOptions, async () => {
				const blob = await asset?.get(data.key);

				return blob != null ? new Uint8Array(await blob.arrayBuffer()) : undefined;
			});
		} catch (error) {
			if (!LimiterFullError.is(error)) {
				throw error;
			}

			return new Response(null, {
				status: 503,
				headers: { "cache-control": "no-store", "retry-after": "5" },
			});
		}

		if (variant == null) {
			return new Response(null, { status: 404 });
		}

		return new Response(variant.body, {
			headers: { ...headers, "content-type": variant.contentType },
		});
	}

	const blob = await asset?.get(data.key);

	if (blob == null) {
		return new Response(null, { status: 404 });
	}

	/** The size of files in s3 is not known here, but was checked when the upload was completed. */
	const isRemote = !Number.isFinite(blob.size);
	const size = isRemote ? data.size : blob.size;
	const range = parseRange(rangeHeader, size);

	if (range === "unsatisfiable") {
		return new Response(null, {
			status: 416,
			headers: { "cache-control": "no-store", "content-range": `bytes */${String(size)}` },
		});
	}

	const content = range != null ? blob.slice(range.start, range.end) : blob;

	/** Bun does not allow headers for responses with files in s3, unless they are streamed. */
	return new Response(isRemote ? content.stream() : content, {
		status: range != null ? 206 : 200,
		headers: {
			...headers,
			"accept-ranges": "bytes",
			...(range != null
				? {
						"content-range": `bytes ${String(range.start)}-${String(range.end - 1)}/${String(size)}`,
						"content-length": String(range.end - range.start),
					}
				: {}),
			"content-type": data.contentType,
			...(!isShownInBrowser(data.contentType) ? { "content-disposition": "attachment" } : {}),
			/** Svgs can contain scripts, which must not run with the site's origin. */
			...(data.contentType === "image/svg+xml"
				? { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
				: {}),
		},
	});
}
