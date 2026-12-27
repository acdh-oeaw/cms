import { isDeepStrictEqual } from "node:util";

import { Result } from "better-result";
import * as v from "valibot";

import { type Actor, canPublish, getAuthor } from "./auth/types.ts";
import type { Config } from "./schema/config.ts";
import { type MergeConflict, mergeChanges } from "./schema/merge.ts";
import { getLocaleVersion } from "./schema/publish-locale.ts";
import { addSectionIds } from "./schema/section-ids.ts";
import { getEntryLocales, isTranslatable } from "./schema/translations.ts";
import {
	type Author,
	type Change,
	type ContentStorage,
	type Ref,
	type Revision,
	publishedRef,
	resolveRef,
} from "./storage/types.ts";
import {
	createForbiddenError,
	EntryConflictError,
	EntryExistsError,
	EntryNotFoundError,
	type EntryTarget,
	EntryValidationError,
	type WriteError,
	type WriteResult,
	createWriter,
	resolveTarget,
	validate,
} from "./writer.ts";

/**
 * Drafts are refs - branches in the github storage - with one entry each, so that editors can work on changes to a
 * published entry without publishing them, and preview them. Publishing writes the entry to `main`, and deletes the
 * draft.
 */
export const draftRefPrefix = "cms/drafts/";

export function getDraftRef(target: EntryTarget): Ref {
	return target.kind === "collection"
		? `${draftRefPrefix}collections/${target.collection}/${target.id}`
		: `${draftRefPrefix}singletons/${target.singleton}`;
}

export function parseDraftRef(ref: Ref): EntryTarget | undefined {
	const segments = ref.startsWith(draftRefPrefix)
		? ref.slice(draftRefPrefix.length).split("/")
		: [];

	if (segments[0] === "collections" && segments.length === 3) {
		return { kind: "collection", collection: segments[1]!, id: segments[2]! };
	}

	if (segments[0] === "singletons" && segments.length === 2) {
		return { kind: "singleton", singleton: segments[1]! };
	}

	return undefined;
}

/**
 * Where a draft's review request is kept: in the draft itself, so that it lasts while the draft is saved again, and
 * goes away with the draft when it is published, or discarded. Outside of `content/`, so it never belongs to an entry.
 */
const reviewRequestPath = ".cms/review";

/**
 * Where a draft keeps which published version it is based on, once one of its languages was published: the draft goes
 * on with the others, but its branch still starts at an earlier version.
 */
const publishedBasePath = ".cms/base";

const PublishedBaseSchema = v.object({ revision: v.string() });

/** Someone asked editors to review - and publish - a draft, e.g. a contributor, who cannot publish themselves. */
export interface ReviewRequest {
	requestedBy: Author;
	/** An iso date-time. */
	requestedAt: string;
}

const ReviewRequestSchema = v.object({
	requestedBy: v.object({ name: v.string(), email: v.string() }),
	requestedAt: v.string(),
});

export interface Draft {
	target: EntryTarget;
	ref: Ref;
	revision: Revision;
	/** The entry directory, e.g. `content/news/my-post`. */
	path: string;
}

export interface EntryVersions {
	published: { revision: Revision; data: unknown };
	draft?: { revision: Revision; data: unknown; reviewRequest?: ReviewRequest };
}

export interface SaveResult extends WriteResult {
	/**
	 * What was saved, if it includes changes someone else made in the meantime. The editor has to go on with this version:
	 * saving without these changes, based on the new revision, would undo them.
	 */
	mergedData?: unknown;
}

export interface PublishResult extends WriteResult {
	/** The draft with what was not published, i.e. changes to other languages. */
	draft?: { revision: Revision };
}

export interface Drafts {
	list: () => Promise<Array<Draft>>;
	/** The published version, and the draft if there is one. `data` is `undefined` for versions without the entry. */
	load: (target: EntryTarget) => Promise<EntryVersions>;
	/**
	 * Saves to the entry's draft, creating it if needed. Drafts can be incomplete, e.g. with a translation which was only
	 * started. `revision` is the revision the editor loaded: of the draft, or of the published content if there was no
	 * draft yet. If someone else changed the entry since, e.g. in another language, their changes are merged - unless both
	 * changed the same field.
	 */
	save: (params: {
		target: EntryTarget;
		data: unknown;
		revision: Revision;
		actor: Actor;
	}) => Promise<Result<SaveResult, WriteError>>;
	/**
	 * Only for editors. Publishes `data` - usually the draft's, possibly with further changes - and deletes the draft.
	 *
	 * With a `locale`, other translations stay as published, and changes to them stay in the draft. Everything which is
	 * not translated is published too, since it is the same in all languages.
	 */
	publish: (params: {
		target: EntryTarget;
		data: unknown;
		revision: Revision;
		actor: Actor;
		locale?: string;
	}) => Promise<Result<PublishResult, WriteError>>;
	/** The review request of a draft, by the draft's revision. */
	getReviewRequest: (revision: Revision) => Promise<ReviewRequest | undefined>;
	/**
	 * Asks for the draft to be reviewed, unless it is incomplete, or someone else changed it since `revision`. Resolves
	 * with the new revision.
	 */
	requestReview: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
		now?: Date;
	}) => Promise<Result<Revision, WriteError>>;
	/** Withdraws the draft's review request, unless someone else changed the draft since `revision`. */
	withdrawReview: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
	}) => Promise<Result<Revision, WriteError>>;
	/** Deletes the draft, unless someone else changed it since `revision`. */
	discard: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
	}) => Promise<Result<void, WriteError>>;
	/** Only for editors. Deletes the published entry, and its draft. */
	remove: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
	}) => Promise<Result<WriteResult | undefined, WriteError>>;
}

const draftChangedError = (): EntryConflictError =>
	new EntryConflictError({
		code: "entry-changed",
		message: "Someone else changed this entry in the meantime.",
	});

/** Saving merges the changes, but what is published should have been seen by the editor. */
const publishConflictError = (): EntryConflictError =>
	new EntryConflictError({
		code: "publish-conflict",
		message:
			"Someone else changed this entry in the meantime. Save a draft to merge the changes, then publish both.",
	});

export function createDrafts(params: { config: Config; storage: ContentStorage }): Drafts {
	const { config, storage } = params;

	const writer = createWriter({ config, storage });

	function resolvePublished(): Promise<Revision> {
		return resolveRef(storage, publishedRef);
	}

	/**
	 * The revision of the published content the editor's change is based on: where the draft branched off, or one of its
	 * languages was last published, or - without a draft - the revision the editor loaded.
	 */
	async function getPublishedBase(
		revision: Revision,
		draftHead: Revision | undefined,
	): Promise<Revision> {
		if (draftHead == null) {
			return revision;
		}

		const base = await storage.read(draftHead, publishedBasePath);

		if (v.is(PublishedBaseSchema, base)) {
			return base.revision;
		}

		return (
			(await storage.getMergeBase(await resolvePublished(), draftHead)) ??
			(await resolvePublished())
		);
	}

	async function getReviewRequest(revision: Revision): Promise<ReviewRequest | undefined> {
		const data = await storage.read(revision, reviewRequestPath);

		return v.is(ReviewRequestSchema, data) ? data : undefined;
	}

	/** Commits a change to the review request on top of the draft, which must not have changed since `revision`. */
	async function updateReviewRequest(params: {
		target: EntryTarget;
		revision: Revision;
		author: Author;
		change: Change;
		action: "request-review" | "withdraw-review";
	}): Promise<Result<Revision, WriteError>> {
		const { target, revision, author, change, action } = params;
		const resolved = resolveTarget(config, target);

		if (resolved.isErr()) {
			return resolved;
		}

		const ref = getDraftRef(target);
		const draftHead = await storage.resolve(ref);

		if (draftHead == null) {
			return Result.err(
				new EntryNotFoundError({
					code: "no-draft",
					message: "There is no draft to review. Save a draft first.",
				}),
			);
		}

		if (draftHead !== revision) {
			return Result.err(draftChangedError());
		}

		const { descriptor, path, getLabel } = resolved.value;
		const data = await storage.read(draftHead, path);

		if (action === "request-review") {
			const validated = validate(descriptor.schema, data);

			if (validated.isErr()) {
				return validated;
			}
		}

		const result = await storage.commit({
			ref,
			expectedRevision: draftHead,
			changes: [change],
			message: config.commitMessage({
				action,
				label: getLabel(data),
			}),
			author,
		});

		return result.isOk() ? Result.ok(result.value) : Result.err(draftChangedError());
	}

	/** Names the fields both changed, so that editors know what to copy before they reload. */
	function getMergeConflictError(fields: ReadonlyArray<MergeConflict>): EntryConflictError {
		return new EntryConflictError({
			code: "merge-conflict",
			message: `Someone else also changed: ${fields.map(({ label, locale }) => (locale != null ? `${label} (${locale})` : label)).join(", ")}.`,
			fields,
		});
	}

	async function saveDraft(params: {
		target: EntryTarget;
		data: unknown;
		revision: Revision;
		author: Author;
		/** Whether to merge changes someone else made since `revision`. */
		canMerge: boolean;
	}): Promise<Result<SaveResult, WriteError>> {
		const { target, revision, author, canMerge } = params;
		const resolved = resolveTarget(config, target);

		if (resolved.isErr()) {
			return resolved;
		}

		const { descriptor, path } = resolved.value;
		const data = addSectionIds(descriptor, params.data);
		const ref = getDraftRef(target);
		const loaded = await storage.read(revision, path);

		/** Again if someone else saves at the same time. */
		for (let attempt = 1; attempt <= 3; attempt++) {
			// oxlint-disable-next-line no-await-in-loop
			const draftHead = await storage.resolve(ref);
			// oxlint-disable-next-line no-await-in-loop
			const head = draftHead ?? (await resolvePublished());
			// oxlint-disable-next-line no-await-in-loop
			const current = await storage.read(head, path);

			let merged: unknown;

			if (!isDeepStrictEqual(loaded, current)) {
				if (loaded === undefined) {
					return Result.err(
						new EntryExistsError({ message: "There already is an entry with this id." }),
					);
				}

				if (current === undefined) {
					return Result.err(
						new EntryConflictError({
							code: "entry-deleted",
							message: "Someone else deleted this entry in the meantime.",
						}),
					);
				}

				if (!canMerge) {
					return Result.err(publishConflictError());
				}

				const result = mergeChanges(descriptor, { base: loaded, mine: data, theirs: current });

				if (result.conflicts.length > 0) {
					return Result.err(getMergeConflictError(result.conflicts));
				}

				merged = result.data;
			}

			/** Checked before creating a draft, which would otherwise be left without changes. */
			const validated = validate(descriptor.schema, merged ?? data, { isDraft: true });

			if (validated.isErr()) {
				return validated;
			}

			// oxlint-disable-next-line no-await-in-loop
			if (draftHead == null && (await storage.createRef(ref, head)).isErr()) {
				continue;
			}

			// oxlint-disable-next-line no-await-in-loop
			const result = await writer.save({
				ref,
				target,
				data: merged ?? data,
				expect: current === undefined ? { type: "absent" } : { type: "unchanged", since: head },
				author,
				action: "draft",
			});

			if (result.isOk()) {
				return Result.ok({ ...result.value, mergedData: merged });
			}

			if (result.error._tag !== "EntryConflictError") {
				return result;
			}
		}

		return Result.err(
			new EntryConflictError({
				code: "try-again",
				message: "The content is changing too quickly to save. Please try again.",
			}),
		);
	}

	const drafts: Drafts = {
		async list() {
			const refs = await storage.listRefs(draftRefPrefix);
			const drafts: Array<Draft> = [];

			for (const { ref, revision } of refs) {
				const target = parseDraftRef(ref);
				const resolved = target != null ? resolveTarget(config, target) : undefined;

				/** Skips drafts of collections, or singletons, which were removed from the config. */
				if (target != null && resolved?.isOk() === true) {
					drafts.push({ target, ref, revision, path: resolved.value.path });
				}
			}

			return drafts;
		},

		async load(target) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				throw resolved.error;
			}

			const { path } = resolved.value;
			const [published, draft] = await Promise.all([
				resolvePublished(),
				storage.resolve(getDraftRef(target)),
			]);

			return {
				published: { revision: published, data: await storage.read(published, path) },
				draft:
					draft != null
						? {
								revision: draft,
								data: await storage.read(draft, path),
								reviewRequest: await getReviewRequest(draft),
							}
						: undefined,
			};
		},

		save: ({ actor, ...params }) =>
			saveDraft({ ...params, author: getAuthor(actor), canMerge: true }),

		async publish({ target, data: input, revision, actor, locale }) {
			if (!canPublish(actor)) {
				return Result.err(createForbiddenError());
			}

			const author = getAuthor(actor);
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			const { descriptor, path, getLabel } = resolved.value;
			const data = addSectionIds(descriptor, input);
			const ref = getDraftRef(target);
			const draftHead = await storage.resolve(ref);

			if (draftHead != null && draftHead !== revision) {
				return Result.err(publishConflictError());
			}

			const base = await getPublishedBase(revision, draftHead);
			const published = await storage.read(base, path);
			const isPublished = published !== undefined;

			if (locale != null) {
				if (
					!isTranslatable(descriptor) ||
					!getEntryLocales(config, descriptor, data).includes(locale)
				) {
					return Result.err(
						new EntryValidationError({
							message: "The entry is not translated to this language.",
							issues: [{ path: "", reason: { code: "not-translated" } }],
						}),
					);
				}

				const version = validate(
					descriptor.schema,
					getLocaleVersion(descriptor, { data, published, locale }).data,
				);

				if (version.isErr()) {
					return version;
				}

				const complete = validate(descriptor.schema, data);

				if (complete.isErr() || !isDeepStrictEqual(complete.value, version.value)) {
					/** Saved first, so that changes to other languages are not lost if anything below fails. */
					const saved = await saveDraft({
						target,
						data,
						revision,
						author,
						canMerge: false,
					});

					if (saved.isErr()) {
						return saved;
					}

					const result = await writer.save({
						target,
						data: version.value,
						expect: isPublished ? { type: "unchanged", since: base } : { type: "absent" },
						author,
						action: isPublished ? "publish" : "create",
					});

					if (result.isErr()) {
						return result;
					}

					const rebased = await storage.commit({
						ref,
						expectedRevision: saved.value.revision,
						changes: [
							{
								type: "put",
								path: publishedBasePath,
								data: { revision: result.value.revision } satisfies v.InferOutput<
									typeof PublishedBaseSchema
								>,
							},
						],
						message: config.commitMessage({ action: "draft", label: getLabel(data) }),
						author,
					});

					/** Someone else saved the draft right after it was saved above. What was published stays published. */
					return Result.ok({
						...result.value,
						draft: { revision: rebased.isOk() ? rebased.value : saved.value.revision },
					});
				}
			}

			const result = await writer.save({
				target,
				data,
				expect: isPublished ? { type: "unchanged", since: base } : { type: "absent" },
				author,
				action: isPublished ? "publish" : "create",
			});

			if (result.isErr()) {
				/** With a draft, it is the published version which changed, so saving the draft again would not help. */
				return draftHead == null && result.error._tag === "EntryConflictError"
					? Result.err(publishConflictError())
					: result;
			}

			if (draftHead != null) {
				await storage.deleteRef(ref);
			}

			return result;
		},

		getReviewRequest,

		requestReview({ target, revision, actor, now = new Date() }) {
			const author = getAuthor(actor);
			const data = { requestedBy: author, requestedAt: now.toISOString() } satisfies ReviewRequest;

			return updateReviewRequest({
				target,
				revision,
				author,
				change: { type: "put", path: reviewRequestPath, data },
				action: "request-review",
			});
		},

		async withdrawReview({ target, revision, actor }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			/** Nothing to withdraw - e.g. someone else withdrew it already. */
			if (
				(await storage.resolve(getDraftRef(target))) === revision &&
				(await getReviewRequest(revision)) == null
			) {
				return Result.ok(revision);
			}

			return updateReviewRequest({
				target,
				revision,
				author: getAuthor(actor),
				change: { type: "delete", path: reviewRequestPath },
				action: "withdraw-review",
			});
		},

		async discard({ target, revision }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			const ref = getDraftRef(target);
			const draftHead = await storage.resolve(ref);

			if (draftHead != null && draftHead !== revision) {
				return Result.err(draftChangedError());
			}

			await storage.deleteRef(ref);

			return Result.ok(undefined);
		},

		async remove({ target, revision, actor }) {
			if (!canPublish(actor)) {
				return Result.err(createForbiddenError());
			}

			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			const ref = getDraftRef(target);
			const draftHead = await storage.resolve(ref);

			if (draftHead != null && draftHead !== revision) {
				return Result.err(draftChangedError());
			}

			const base = await getPublishedBase(revision, draftHead);
			let result: Result<WriteResult | undefined, WriteError> = Result.ok(undefined);

			/** An entry which only exists as a draft is removed by discarding the draft. */
			if ((await storage.read(base, resolved.value.path)) !== undefined) {
				result = await writer.remove({ target, since: base, author: getAuthor(actor) });
			} else if (draftHead == null) {
				return Result.err(
					new EntryNotFoundError({ code: "not-found", message: "There is no entry with this id." }),
				);
			}

			if (result.isOk() && draftHead != null) {
				await storage.deleteRef(ref);
			}

			return result;
		},
	};

	return drafts;
}
