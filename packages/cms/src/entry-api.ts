import type { Result } from "better-result";
import * as v from "valibot";

import { type ApiErrorBody, createErrorResponse } from "./api-errors.ts";
import type { Session } from "./auth/sessions.ts";
import type { Cms } from "./cms.ts";
import { getLogger } from "./logger.ts";
import { mediaCollectionName } from "./shared/media-collection.ts";
import type { RequestContext } from "./request.ts";
import { EntryIdSchema } from "./schema/fields.ts";
import { maxReviewNoteLength } from "./shared/review-note.ts";
import { describeUsages, getReviewSummary } from "./summaries.ts";
import { findUsages } from "./usages.ts";
import type { Revision } from "./storage/types.ts";
import type { EntryTarget } from "./target.ts";
import type { WriteError } from "./writer.ts";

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

		case "ForbiddenError": {
			return { code: "forbidden" };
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
	ForbiddenError: 403,
	EntryValidationError: 422,
	EntryNotFoundError: 404,
	EntryConflictError: 409,
	EntryExistsError: 409,
} as const;

export function toErrorResponse(error: WriteError): Response {
	return createErrorResponse(getErrorBody(error), { status: errorStatus[error._tag] });
}

const RevisionSchema = v.pipe(v.string(), v.nonEmpty());

const DataBodySchema = v.object({
	data: v.unknown(),
	revision: RevisionSchema,
	/** Fails if the entry exists already, see `Drafts`. */
	isNew: v.optional(v.boolean()),
});

const PublishBodySchema = v.object({
	/** Without it, the draft is published as it was saved. */
	data: v.optional(v.unknown()),
	revision: RevisionSchema,
	/** Publishes only this language, see `Drafts`. */
	locale: v.optional(v.string()),
	isNew: v.optional(v.boolean()),
});

const RevisionBodySchema = v.object({ revision: RevisionSchema });

const RequestChangesBodySchema = v.object({
	revision: RevisionSchema,
	note: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(maxReviewNoteLength)),
});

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
	approve: EntryHandler;
	requestChanges: EntryHandler;
	publish: EntryHandler;
	remove: EntryHandler;
} {
	const { drafts, comments } = cms;

	/** Once the entry is gone. Failing here must not look as if deleting the entry had failed. */
	async function removeComments(
		context: RequestContext,
		{ target, session }: { target: EntryTarget; session: Session },
	): Promise<void> {
		try {
			(await comments.removeAll({ target, actor: session })).unwrap();
		} catch (error) {
			getLogger(cms, context).error("Deleting the comments of a deleted entry failed.", error);
		}
	}

	/** With the review, since the admin ui does not know e.g. the name of who is signed in. */
	async function toReviewResponse(
		target: EntryTarget,
		result: Result<Revision, WriteError>,
	): Promise<Response> {
		if (result.isErr()) {
			return toErrorResponse(result.error);
		}

		const revision = result.value;

		return Response.json({
			revision,
			review: getReviewSummary(await drafts.getReview({ target, revision })),
		});
	}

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
				isNew: body.data.isNew,
				actor: session,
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
					review: getReviewSummary(draft?.review),
				},
			});
		},

		async discardDraft(context, { target, session }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.discard({
				target,
				actor: session,
				revision: body.data.revision,
			});

			if (result.isErr()) {
				return toErrorResponse(result.error);
			}

			if ((await drafts.load(target)).published.data === undefined) {
				await removeComments(context, { target, session });
			}

			return Response.json({});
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
				actor: session,
			});

			return toReviewResponse(target, result);
		},

		async approve(context, { target, session }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const { revision } = body.data;

			return toReviewResponse(target, await drafts.approve({ target, revision, actor: session }));
		},

		async requestChanges(context, { target, session }) {
			const body = await parseBody(context.request, RequestChangesBodySchema);

			if ("response" in body) {
				return body.response;
			}

			return toReviewResponse(
				target,
				await drafts.requestChanges({ target, ...body.data, actor: session }),
			);
		},

		async withdrawReview(context, { target, session }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.withdrawReview({
				target,
				revision: body.data.revision,
				actor: session,
			});

			return result.isOk()
				? Response.json({ revision: result.value })
				: toErrorResponse(result.error);
		},

		async publish(context, { target, session }) {
			const body = await parseBody(context.request, PublishBodySchema);

			if ("response" in body) {
				return body.response;
			}

			const result = await drafts.publish({
				target,
				data: body.data.data,
				locale: body.data.locale,
				isNew: body.data.isNew,
				revision: body.data.revision,
				actor: session,
			});

			if (result.isErr()) {
				return toErrorResponse(result.error);
			}

			await cms.invalidate(context.invalidate, result.value.paths);

			const { draft } = result.value;

			return Response.json({
				revision: draft?.revision ?? result.value.revision,
				hasDraft: draft != null,
				publishedRevision: result.value.revision,
			});
		},

		async remove(context, { target, session }) {
			const body = await parseBody(context.request, RevisionBodySchema);

			if ("response" in body) {
				return body.response;
			}

			/** Media is checked for usages, and its file deleted too. */
			const result =
				target.kind === "collection" && target.collection === mediaCollectionName
					? await cms
							.getMedia()
							.remove({ id: target.id, revision: body.data.revision, actor: session })
					: await drafts.remove({ target, revision: body.data.revision, actor: session });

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

			await removeComments(context, { target, session });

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
