import { Result, TaggedError } from "better-result";
import * as v from "valibot";

import type { SealedCodec } from "../auth/sealed.ts";
import { type Actor, canPublish, getAuthor } from "../auth/types.ts";
import type { Drafts } from "../drafts.ts";
import type { AssetStorage } from "./assets.ts";
import { type MediaContentType, isMediaContentType, mediaContentTypes } from "./content-types.ts";
import type { Config } from "../schema/config.ts";
import { slugify } from "../slug.ts";
import type { ContentStorage, Revision } from "../storage/types.ts";
import { type EntryUsage, findUsages } from "../usages.ts";
import {
	type WriteError,
	type WriteResult,
	createForbiddenError,
	createWriter,
} from "../writer.ts";

export class MediaUploadError extends TaggedError("MediaUploadError")<{
	readonly code: "file-too-large" | "unsupported-file-type" | "upload-expired" | "upload-failed";
	readonly message: string;
}> {}

export class MediaInUseError extends TaggedError("MediaInUseError")<{
	readonly message: string;
	readonly usages: ReadonlyArray<MediaUsage>;
}> {}

export type MediaUsage = EntryUsage;

/** Sealed into the upload url for uploads through the server, so that it accepts exactly the announced file. */
export const UploadTokenSchema = v.object({
	key: v.string(),
	contentType: v.string(),
	size: v.number(),
});

export type UploadToken = v.InferOutput<typeof UploadTokenSchema>;

export interface Upload {
	id: string;
	key: string;
	/** `PUT` the file here, with the given headers. */
	url: string;
	headers: Record<string, string>;
}

export interface MediaService {
	/** Validates an upload, and returns where to `PUT` the file. The media entry is created by `complete()`. */
	createUpload: (params: {
		filename: string;
		contentType: string;
		size: number;
		actor: Actor;
	}) => Promise<Result<Upload, MediaUploadError>>;
	/** Stores a file uploaded through the server, i.e. when the asset storage has no direct upload urls. */
	receiveUpload: (params: {
		token: string;
		content: Uint8Array;
		actor: Actor;
	}) => Promise<Result<void, MediaUploadError>>;
	/** Creates the media entry for an uploaded file. */
	complete: (params: {
		id: string;
		key: string;
		filename: string;
		contentType: string;
		width?: number;
		height?: number;
		alt?: string;
		actor: Actor;
	}) => Promise<Result<WriteResult, MediaUploadError | WriteError>>;
	/** Entries which reference the media entry, in their published version or a draft. */
	findUsages: (id: string) => Promise<Array<MediaUsage>>;
	/** Only for editors. Deletes the media entry and its file - unless it is still used. */
	remove: (params: {
		id: string;
		revision: Revision;
		actor: Actor;
	}) => Promise<Result<WriteResult | undefined, MediaInUseError | WriteError>>;
}

function formatSize(bytes: number): string {
	return `${String(Math.round(bytes / 1024 / 1024))} mb`;
}

/** Ids are random, since many uploads share file names like `image.jpg` - but start with the name, to be readable. */
function createId(filename: string): string {
	const name = slugify(filename.replace(/\.[^.]*$/, ""))
		.slice(0, 40)
		.replace(/-+$/, "");
	const random = Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) =>
		(byte % 36).toString(36),
	).join("");

	return `${name === "" ? "file" : name}-${random}`;
}

function createFilename(filename: string, contentType: MediaContentType): string {
	const name = slugify(filename.replace(/\.[^.]*$/, ""))
		.slice(0, 80)
		.replace(/-+$/, "");

	return `${name === "" ? "file" : name}.${mediaContentTypes[contentType]}`;
}

export function createMediaService(params: {
	config: Config;
	storage: ContentStorage;
	drafts: Drafts;
	/** The name of the media collection in the config. */
	collection: string;
	/** All configured asset storages - including ones which only serve files uploaded before switching storages. */
	assets: Readonly<Record<string, AssetStorage>>;
	/** Where new uploads go. */
	uploadTo: string;
	uploadTokens: SealedCodec<UploadToken>;
	/** In bytes. */
	maxSize: number;
}): MediaService {
	const { config, storage, drafts, collection, assets, uploadTo, uploadTokens, maxSize } = params;

	const writer = createWriter({ config, storage });
	const mediaCollection = config.collections[collection];

	if (mediaCollection == null) {
		throw new Error(`The media collection "${collection}" is not configured.`);
	}

	function getAssets(name: string): AssetStorage {
		const asset = assets[name];

		if (asset == null) {
			throw new Error(`The "${name}" asset storage is not configured.`);
		}

		return asset;
	}

	function findMediaUsages(id: string): Promise<Array<EntryUsage>> {
		return findUsages({ config, storage, drafts }, { collection, id });
	}

	return {
		async createUpload({ filename, contentType, size }) {
			if (!isMediaContentType(contentType)) {
				return Result.err(
					new MediaUploadError({
						code: "unsupported-file-type",
						message: `Files of type "${contentType}" cannot be uploaded.`,
					}),
				);
			}

			if (!Number.isInteger(size) || size <= 0 || size > maxSize) {
				return Result.err(
					new MediaUploadError({
						code: "file-too-large",
						message: `Files must be smaller than ${formatSize(maxSize)}.`,
					}),
				);
			}

			const id = createId(filename);
			const target = getAssets(uploadTo);
			const key = target.createKey(id, createFilename(filename, contentType));
			const headers = { "content-type": contentType };

			const url =
				(await target.createUploadUrl({ key, contentType, expiresIn: 15 * 60 })) ??
				`/api/cms/media/uploads/${await uploadTokens.seal({ key, contentType, size }, { maxAge: 15 * 60 })}`;

			return Result.ok({ id, key, url, headers });
		},

		async receiveUpload({ token, content, actor }) {
			const upload = await uploadTokens.unseal(token);

			if (upload == null) {
				return Result.err(
					new MediaUploadError({
						code: "upload-expired",
						message: "The upload has expired. Please try again.",
					}),
				);
			}

			if (content.byteLength !== upload.size) {
				return Result.err(
					new MediaUploadError({
						code: "upload-failed",
						message: "The file does not match the announced upload.",
					}),
				);
			}

			await getAssets(uploadTo).put({
				key: upload.key,
				content,
				contentType: upload.contentType,
				author: getAuthor(actor),
			});

			return Result.ok(undefined);
		},

		async complete({ id, key, filename, contentType, width, height, alt = "", actor }) {
			const target = getAssets(uploadTo);

			/** The key must be the one `createUpload()` derived for this id - so it cannot point at another file. */
			if (
				!isMediaContentType(contentType) ||
				key !== target.createKey(id, key.slice(key.lastIndexOf("/") + 1))
			) {
				return Result.err(
					new MediaUploadError({ code: "upload-failed", message: "The upload is invalid." }),
				);
			}

			const stat = await target.stat(key);

			if (stat == null) {
				return Result.err(
					new MediaUploadError({
						code: "upload-failed",
						message: "The file was not uploaded. Please try again.",
					}),
				);
			}

			/** Presigned urls cannot limit the size, so it is checked afterwards. */
			if (stat.size > maxSize) {
				await target.delete(key);

				return Result.err(
					new MediaUploadError({
						code: "file-too-large",
						message: `Files must be smaller than ${formatSize(maxSize)}.`,
					}),
				);
			}

			const [defaultLocale] = mediaCollection.translationLocales;

			return writer.save({
				target: { kind: "collection", collection, id },
				data: {
					/** Not translated yet, unless there is an alternative text. */
					...(defaultLocale != null
						? { translations: alt !== "" ? { [defaultLocale]: { alt } } : {} }
						: { alt }),
					filename,
					contentType,
					size: stat.size,
					...(width != null ? { width: Math.round(width) } : {}),
					...(height != null ? { height: Math.round(height) } : {}),
					storage: target.name,
					key,
				},
				expect: { type: "absent" },
				author: getAuthor(actor),
				action: "upload",
			});
		},

		findUsages: findMediaUsages,

		async remove({ id, revision, actor }) {
			if (!canPublish(actor)) {
				return Result.err(createForbiddenError());
			}

			const usages = await findMediaUsages(id);

			if (usages.length > 0) {
				return Result.err(
					new MediaInUseError({
						message: "This file is still used, and cannot be deleted.",
						usages,
					}),
				);
			}

			const path = `${mediaCollection.path}/${id}`;
			const data = (await storage.read(revision, path)) as
				{ storage?: string; key?: string } | undefined;
			const result = await drafts.remove({
				target: { kind: "collection", collection, id },
				revision,
				actor,
			});

			/** After the entry, so that a failure leaves an unused file behind, rather than an entry without its file. */
			if (result.isOk() && data?.storage != null && data.key != null) {
				await getAssets(data.storage).delete(data.key);
			}

			return result;
		},
	};
}
