import type { APIContext, APIRoute } from "astro";
import * as v from "valibot";

import { type Session, canPublish } from "./auth/sessions.ts";
import type { Cms } from "./cms.ts";
import { handleRateLimits } from "./http.ts";
import { mediaCollectionName } from "./media/collection.ts";
import type { Author } from "./storage/types.ts";
import type { EntryTarget, WriteError } from "./writer.ts";

export function getAuthor(session: Session | undefined): Author {
	if (session == null) {
		/** The middleware only lets signed-in users through. */
		throw new Error("Not signed in.");
	}

	return { name: session.identity.name, email: session.identity.email };
}

/** For contributors, who may not publish - the admin ui does not offer it to them either. */
function forbidden(): Response {
	return Response.json(
		{ message: "Only editors can publish, or delete published entries." },
		{ status: 403 },
	);
}

/** Parses a json request body, or returns a 400 response. */
export async function parseBody<TSchema extends v.GenericSchema>(
	request: Request,
	schema: TSchema,
): Promise<{ data: v.InferOutput<TSchema> } | { response: Response }> {
	const json: unknown = await request.json().catch(() => undefined);
	const result = v.safeParse(schema, json);

	if (!result.success) {
		return { response: Response.json({ message: "Invalid request body." }, { status: 400 }) };
	}

	return { data: result.output };
}

export function toErrorResponse(error: WriteError): Response {
	switch (error._tag) {
		case "EntryValidationError": {
			return Response.json({ message: error.message, issues: error.issues }, { status: 422 });
		}

		case "EntryNotFoundError": {
			return Response.json({ message: error.message }, { status: 404 });
		}

		case "EntryConflictError":
		case "EntryExistsError": {
			return Response.json({ message: error.message }, { status: 409 });
		}
	}
}

const RevisionSchema = v.pipe(v.string(), v.nonEmpty());

const DataBodySchema = v.object({ data: v.unknown(), revision: RevisionSchema });

const RevisionBodySchema = v.object({ revision: RevisionSchema });

/**
 * Handlers for an entry - of a collection, or a singleton, as determined by `getTarget` from the route parameters. All
 * bodies include the `revision` the editor loaded, for conflict detection.
 */
export function createEntryRoutes(
	cms: Cms,
	getTarget: (params: APIContext["params"]) => EntryTarget,
): {
	saveDraft: APIRoute;
	discardDraft: APIRoute;
	requestReview: APIRoute;
	withdrawReview: APIRoute;
	publish: APIRoute;
	remove: APIRoute;
} {
	const { drafts } = cms;

	return {
		saveDraft: handleRateLimits(async (context) => {
			const body = await parseBody(context.request, DataBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.save({
				target: getTarget(context.params),
				data: body.data.data,
				revision: body.data.revision,
				author: getAuthor(context.locals.session),
			});

			/** Drafts are not public, so there is nothing to invalidate. */
			return result.isOk()
				? Response.json({ revision: result.value.revision })
				: toErrorResponse(result.error);
		}),

		discardDraft: handleRateLimits(async (context) => {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.discard({
				target: getTarget(context.params),
				revision: body.data.revision,
			});

			return result.isOk() ? Response.json({}) : toErrorResponse(result.error);
		}),

		/** Anyone may ask for a review, e.g. contributors, who cannot publish themselves. */
		requestReview: handleRateLimits(async (context) => {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.requestReview({
				target: getTarget(context.params),
				revision: body.data.revision,
				author: getAuthor(context.locals.session),
			});

			return result.isOk()
				? Response.json({ revision: result.value })
				: toErrorResponse(result.error);
		}),

		withdrawReview: handleRateLimits(async (context) => {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.withdrawReview({
				target: getTarget(context.params),
				revision: body.data.revision,
				author: getAuthor(context.locals.session),
			});

			return result.isOk()
				? Response.json({ revision: result.value })
				: toErrorResponse(result.error);
		}),

		publish: handleRateLimits(async (context) => {
			if (!canPublish(context.locals.session)) {
				return forbidden();
			}

			const body = await parseBody(context.request, DataBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.publish({
				target: getTarget(context.params),
				data: body.data.data,
				revision: body.data.revision,
				author: getAuthor(context.locals.session),
			});

			if (result.isErr()) {
				return toErrorResponse(result.error);
			}

			await cms.invalidate(context, result.value.paths);

			return Response.json({ revision: result.value.revision });
		}),

		remove: handleRateLimits(async (context) => {
			if (!canPublish(context.locals.session)) {
				return forbidden();
			}

			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const target = getTarget(context.params);
			const author = getAuthor(context.locals.session);

			/** Media is checked for usages, and its file deleted too. */
			const result =
				target.kind === "collection" && target.collection === mediaCollectionName
					? await cms.getMedia().remove({ id: target.id, revision: body.data.revision, author })
					: await drafts.remove({ target, revision: body.data.revision, author });

			if (result.isErr()) {
				return result.error._tag === "MediaInUseError"
					? Response.json(
							{ message: result.error.message, usages: result.error.usages },
							{ status: 409 },
						)
					: toErrorResponse(result.error);
			}

			if (result.value != null) {
				await cms.invalidate(context, result.value.paths);
			}

			return Response.json({});
		}),
	};
}
