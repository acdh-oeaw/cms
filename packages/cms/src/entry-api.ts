import * as v from "valibot";

import { type ApiErrorBody, createErrorResponse } from "./api-errors.ts";
import { type Session, canPublish } from "./auth/sessions.ts";
import type { Cms } from "./cms.ts";
import { mediaCollectionName } from "./media/collection.ts";
import type { RequestContext } from "./request.ts";
import { EntryIdSchema } from "./schema/fields.ts";
import type { Author } from "./storage/types.ts";
import { describeUsages } from "./summaries.ts";
import { findUsages } from "./usages.ts";
import type { EntryTarget, WriteError } from "./writer.ts";

export function getAuthor(session: Session): Author {
	return { name: session.identity.name, email: session.identity.email };
}

/** For contributors, who may not publish - the admin ui does not offer it to them either. */
function forbidden(): Response {
	return createErrorResponse({ code: "forbidden" }, { status: 403 });
}

/** Parses a json request body, or returns a 400 response. */
export async function parseBody<TSchema extends v.GenericSchema>(
	request: Request,
	schema: TSchema,
): Promise<{ data: v.InferOutput<TSchema> } | { response: Response }> {
	const json: unknown = await request.json().catch(() => undefined);
	const result = v.safeParse(schema, json);

	if (!result.success) {
		return { response: createErrorResponse({ code: "invalid-request" }, { status: 400 }) };
	}

	return { data: result.output };
}

function getErrorBody(error: WriteError): ApiErrorBody {
	switch (error._tag) {
		case "EntryValidationError": {
			return { code: "invalid-entry", issues: error.issues };
		}

		case "EntryExistsError": {
			return { code: "already-exists" };
		}

		case "EntryNotFoundError": {
			return { code: error.code };
		}

		case "EntryConflictError": {
			return error.code === "merge-conflict"
				? { code: error.code, fields: error.fields ?? [] }
				: { code: error.code };
		}
	}
}

const errorStatus = {
	EntryValidationError: 422,
	EntryNotFoundError: 404,
	EntryConflictError: 409,
	EntryExistsError: 409,
} as const;

export function toErrorResponse(error: WriteError): Response {
	return createErrorResponse(getErrorBody(error), { status: errorStatus[error._tag] });
}

const RevisionSchema = v.pipe(v.string(), v.nonEmpty());

const DataBodySchema = v.object({ data: v.unknown(), revision: RevisionSchema });

const PublishBodySchema = v.object({
	...DataBodySchema.entries,
	/** Publishes only this language, see `Drafts`. */
	locale: v.optional(v.string()),
});

const RevisionBodySchema = v.object({ revision: RevisionSchema });

type EntryHandler = (
	context: RequestContext,
	params: { target: EntryTarget; session: Session },
) => Promise<Response>;

/**
 * Handlers for an entry - of a collection, or a singleton. All bodies include the `revision` the editor loaded, for
 * conflict detection.
 */
export function createEntryHandlers(cms: Cms): {
	saveDraft: EntryHandler;
	discardDraft: EntryHandler;
	requestReview: EntryHandler;
	withdrawReview: EntryHandler;
	publish: EntryHandler;
	remove: EntryHandler;
} {
	const { drafts } = cms;

	return {
		async saveDraft(context, { target, session }) {
			const body = await parseBody(context.request, DataBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.save({
				target,
				data: body.data.data,
				revision: body.data.revision,
				author: getAuthor(session),
			});

			if (result.isErr()) {
				return toErrorResponse(result.error);
			}

			/** Drafts are not public, so there is nothing to invalidate. */
			const { revision, mergedData } = result.value;

			if (mergedData === undefined) {
				return Response.json({ revision });
			}

			/** Someone else may also have published the entry, or requested a review. */
			const { published, draft } = await drafts.load(target);

			return Response.json({
				revision,
				merged: {
					data: mergedData,
					publishedData: published.data,
					isReviewRequested: draft?.reviewRequest != null,
				},
			});
		},

		async discardDraft(context, { target }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.discard({
				target,
				revision: body.data.revision,
			});

			return result.isOk() ? Response.json({}) : toErrorResponse(result.error);
		},

		/** Anyone may ask for a review, e.g. contributors, who cannot publish themselves. */
		async requestReview(context, { target, session }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.requestReview({
				target,
				revision: body.data.revision,
				author: getAuthor(session),
			});

			return result.isOk()
				? Response.json({ revision: result.value })
				: toErrorResponse(result.error);
		},

		async withdrawReview(context, { target, session }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.withdrawReview({
				target,
				revision: body.data.revision,
				author: getAuthor(session),
			});

			return result.isOk()
				? Response.json({ revision: result.value })
				: toErrorResponse(result.error);
		},

		async publish(context, { target, session }) {
			if (!canPublish(session)) {
				return forbidden();
			}

			const body = await parseBody(context.request, PublishBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.publish({
				target,
				data: body.data.data,
				locale: body.data.locale,
				revision: body.data.revision,
				author: getAuthor(session),
			});

			if (result.isErr()) {
				return toErrorResponse(result.error);
			}

			await cms.invalidate(context.invalidate, result.value.paths);

			const { draft } = result.value;

			return Response.json({
				revision: draft?.revision ?? result.value.revision,
				hasDraft: draft != null,
			});
		},

		async remove(context, { target, session }) {
			if (!canPublish(session)) {
				return forbidden();
			}

			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const author = getAuthor(session);

			/** Media is checked for usages, and its file deleted too. */
			const result =
				target.kind === "collection" && target.collection === mediaCollectionName
					? await cms.getMedia().remove({ id: target.id, revision: body.data.revision, author })
					: await drafts.remove({ target, revision: body.data.revision, author });

			if (result.isErr()) {
				return result.error._tag === "MediaInUseError"
					? createErrorResponse(
							{ code: "file-in-use", usages: result.error.usages },
							{ status: 409 },
						)
					: toErrorResponse(result.error);
			}

			if (result.value != null) {
				await cms.invalidate(context.invalidate, result.value.paths);
			}

			return Response.json({});
		},
	};
}

/** Where an entry is used, for the admin ui to warn before it is deleted. */
export async function getEntryUsages(
	cms: Cms,
	entry: { collection: string; id: string },
): Promise<Response> {
	const { collection, id } = entry;

	if (!Object.hasOwn(cms.config.collections, collection) || !v.is(EntryIdSchema, id)) {
		return createErrorResponse({ code: "not-found" }, { status: 404 });
	}

	return Response.json({ usages: await describeUsages(cms, await findUsages(cms, entry)) });
}
