import type { APIRoute } from "astro";
import * as v from "valibot";
import { cms } from "virtual:acdh-cms/server";

import { getMediaOption } from "../admin/server.ts";
import { getAuthor, parseBody, toErrorResponse } from "../api.ts";
import { handleRateLimits } from "../http.ts";

const BodySchema = v.object({
	id: v.string(),
	key: v.string(),
	filename: v.pipe(v.string(), v.maxLength(200)),
	contentType: v.string(),
	width: v.optional(v.pipe(v.number(), v.minValue(1))),
	height: v.optional(v.pipe(v.number(), v.minValue(1))),
});

/** Completes an upload: creates the media entry for the uploaded file. Responds with the new media option. */
export const POST: APIRoute = handleRateLimits(async (context) => {
	const body = await parseBody(context.request, BodySchema);

	if ("response" in body) {
		return body.response;
	}

	const result = await cms
		.getMedia()
		.complete({ ...body.data, author: getAuthor(context.locals.session) });

	if (result.isErr()) {
		return result.error._tag === "MediaUploadError"
			? Response.json({ message: result.error.message }, { status: 422 })
			: toErrorResponse(result.error);
	}

	await cms.invalidate(context, result.value.paths);

	return Response.json(await getMediaOption(cms, body.data.id, result.value.revision), {
		status: 201,
	});
});
