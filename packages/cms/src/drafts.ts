import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { Result } from "better-result";
import * as v from "valibot";

import { type Actor, canPublish, getAuthor } from "./auth/types.ts";
import type { Logger } from "./logger.ts";
import type { Config } from "./schema/config.ts";
import { type MergeConflict, mergeChanges } from "./schema/merge.ts";
import { isRecord } from "./schema/is-record.ts";
import { getLocaleVersion } from "./schema/publish-locale.ts";
import { findReadOnlyChanges, hasReadOnlyFields } from "./schema/read-only.ts";
import { addSectionIds } from "./schema/section-ids.ts";
import { getEntryLocales, isTranslatable } from "./schema/translations.ts";
import {
	type Author,
	type ContentStorage,
	type Ref,
	type Revision,
	defaultRefPrefix,
	resolvePublished as resolvePublishedRef,
} from "./storage/types.ts";
import {
	EntryNotFoundError,
	type EntryTarget,
	type ResolvedTarget,
	resolveTarget,
} from "./target.ts";
import {
	createForbiddenError,
	EntryConflictError,
	EntryExistsError,
	EntryValidationError,
	type WriteError,
	type WriteResult,
	createWriter,
	validate,
} from "./writer.ts";

/**
 * Drafts are refs - branches in the github storage - with one entry each, so that editors can work on changes to a
 * published entry without publishing them, and preview them. Publishing writes the entry to the published ref, and deletes
 * the draft.
 */
export function getDraftRefPrefix(storage: Pick<ContentStorage, "refPrefix">): string {
	return `${storage.refPrefix ?? defaultRefPrefix}drafts/`;
}

/** Only for resolved targets, since anything else could lead to a ref which is not a draft. */
export function getDraftRef(prefix: string, { target }: ResolvedTarget): Ref {
	return target.kind === "collection"
		? `${prefix}collections/${target.collection}/${target.id}`
		: `${prefix}singletons/${target.singleton}`;
}

export function parseDraftRef(prefix: string, ref: Ref): EntryTarget | undefined {
	const segments = ref.startsWith(prefix) ? ref.slice(prefix.length).split("/") : [];

	if (segments[0] === "collections" && segments.length === 3) {
		return { kind: "collection", collection: segments[1]!, id: segments[2]! };
	}

	if (segments[0] === "singletons" && segments.length === 2) {
		return { kind: "singleton", singleton: segments[1]! };
	}

	return undefined;
}

/**
 * Where a draft's review is kept: in the draft itself, so that it lasts while the draft is saved again, and
 * goes away with the draft when it is published, or discarded. Outside of `content/`, so it never belongs to an entry.
 */
const reviewPath = ".cms/review";

/**
 * Where a draft keeps which published version it is based on, once one of its languages was published: the draft goes
 * on with the others, but its branch still starts at an earlier version.
 */
const publishedBasePath = ".cms/base";

const PublishedBaseSchema = v.object({ revision: v.string() });

export interface ReviewDecision {
	by: Author;
	/** An iso date-time. */
	at: string;
}

/** Someone asked editors to review - and publish - a draft, e.g. a contributor, who cannot publish themselves. */
export type Review = {
	requestedBy: Author;
	/** An iso date-time. */
	requestedAt: string;
} & (
	| { status: "approved"; decision: ReviewDecision }
	/** Until a review is requested again. */
	| { status: "changes-requested"; decision: ReviewDecision & { note: string } }
	/** Not decided yet, or changed since it was approved. */
	| { status: "requested" }
);

const AuthorSchema = v.object({ name: v.string(), email: v.string() });

/** As stored. Without a decision, a review was only requested. */
const StoredReviewSchema = v.object({
	requestedBy: AuthorSchema,
	requestedAt: v.string(),
	decision: v.optional(
		v.variant("status", [
			v.object({
				status: v.literal("approved"),
				by: AuthorSchema,
				at: v.string(),
				/** Of what was approved, see `getContentHash()`. */
				contentHash: v.string(),
			}),
			v.object({
				status: v.literal("changes-requested"),
				by: AuthorSchema,
				at: v.string(),
				note: v.string(),
			}),
		]),
	),
});

type StoredReview = v.InferOutput<typeof StoredReviewSchema>;

/**
 * Identifies the content of an entry, independent of the order of keys. An approval is only for the content which was
 * reviewed, however it is changed afterwards. Not the revision, since not all storages have a history.
 */
function getContentHash(data: unknown): string {
	const json = JSON.stringify(data, (_key, value: unknown) =>
		isRecord(value)
			? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)))
			: value,
	);

	return createHash("sha256").update(json).digest("hex");
}

function toReview(stored: StoredReview, data: unknown): Review {
	const { requestedBy, requestedAt, decision } = stored;
	const request = { requestedBy, requestedAt };

	if (decision == null) {
		return { ...request, status: "requested" };
	}

	const { by, at } = decision;

	if (decision.status === "changes-requested") {
		return { ...request, status: decision.status, decision: { by, at, note: decision.note } };
	}

	return decision.contentHash === getContentHash(data)
		? { ...request, status: decision.status, decision: { by, at } }
		: { ...request, status: "requested" };
}

export interface Draft {
	target: EntryTarget;
	ref: Ref;
	revision: Revision;
	/** The entry directory, e.g. `content/news/my-post`. */
	path: string;
}

export interface EntryVersions {
	published: { revision: Revision; data: unknown };
	draft?: { revision: Revision; data: unknown; review?: Review };
}

export interface SaveResult extends WriteResult {
	/**
	 * What was saved, if it includes changes someone else made in the meantime. The editor has to go on with this version:
	 * saving without these changes, based on the new revision, would undo them.
	 */
	mergedData?: unknown;
}

export interface PublishResult extends WriteResult {
	/** The draft with what was not published, i.e. changes to other languages - or which could not be deleted. */
	draft?: { revision: Revision };
}

export interface Drafts {
	/** With `isFresh`, includes what other processes changed in the last seconds, see `ContentStorage["listRefs"]`. */
	list: (options?: { isFresh?: boolean }) => Promise<Array<Draft>>;
	/** The published version, and the draft if there is one. `data` is `undefined` for versions without the entry. */
	load: (target: EntryTarget) => Promise<EntryVersions>;
	/**
	 * Saves to the entry's draft, creating it if needed. Drafts can be incomplete, e.g. with a translation which was only
	 * started. `revision` is the revision the editor loaded: of the draft, or of the published content if there was no
	 * draft yet. If someone else changed the entry since, e.g. in another language, their changes are merged - unless both
	 * changed the same field.
	 *
	 * With `isNew`, fails if there already is an entry, or a draft, with this id. Without it, an entry which existed at
	 * `revision` is changed.
	 */
	save: (params: {
		target: EntryTarget;
		data: unknown;
		revision: Revision;
		actor: Actor;
		isNew?: boolean;
	}) => Promise<Result<SaveResult, WriteError>>;
	/**
	 * Only for editors. Publishes `data` - usually the draft's, possibly with further changes - and deletes the draft.
	 * Without `data`, publishes the draft as it was saved, e.g. from a list of drafts. `revision` is the draft's then.
	 *
	 * With a `locale`, other translations stay as published, and changes to them stay in the draft. Everything which is
	 * not translated is published too, since it is the same in all languages.
	 *
	 * `isNew` is the same as for `save()`.
	 */
	publish: (params: {
		target: EntryTarget;
		data?: unknown;
		revision: Revision;
		actor: Actor;
		locale?: string;
		isNew?: boolean;
	}) => Promise<Result<PublishResult, WriteError>>;
	/** The review of a draft, if one was requested. `revision` is the draft's. */
	getReview: (params: { target: EntryTarget; revision: Revision }) => Promise<Review | undefined>;
	/**
	 * Asks for the draft to be reviewed, unless it is incomplete, or someone else changed it since `revision`. Resolves
	 * with the new revision. Replaces an earlier decision, e.g. after the requested changes were made.
	 */
	requestReview: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
		now?: Date;
	}) => Promise<Result<Revision, WriteError>>;
	/**
	 * Only for editors. Approves the draft, if a review was requested. The approval ends when the content changes. It only
	 * is information: editors can publish drafts without one, and contributors cannot publish with one.
	 */
	approve: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
		now?: Date;
	}) => Promise<Result<Revision, WriteError>>;
	/** Only for editors. Sends the draft back, if a review was requested, with a note on what to change. */
	requestChanges: (params: {
		target: EntryTarget;
		revision: Revision;
		actor: Actor;
		note: string;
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

function entryExistsError(): EntryExistsError {
	return new EntryExistsError({ message: "There already is an entry with this id." });
}

/** Saving merges the changes, but what is published should have been seen by the editor. */
const publishConflictError = (): EntryConflictError =>
	new EntryConflictError({
		code: "publish-conflict",
		message:
			"Someone else changed this entry in the meantime. Save a draft to merge the changes, then publish both.",
	});

export function createDrafts(params: {
	config: Config;
	storage: ContentStorage;
	logger?: Logger;
}): Drafts {
	const { config, storage, logger = console } = params;

	const writer = createWriter({ config, storage });
	const draftRefPrefix = getDraftRefPrefix(storage);

	function resolvePublished(): Promise<Revision> {
		return resolvePublishedRef(storage);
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

	/**
	 * Refuses changes to read-only fields, which the admin ui does not allow either. Compared with the published version
	 * the change is based on, or with the draft of an entry which was not published yet. Trusted code may change them.
	 */
	function checkReadOnlyFields(
		{ descriptor }: ResolvedTarget,
		actor: Actor,
		versions: { data: unknown; previous: unknown },
	): Result<void, EntryValidationError> {
		const paths = actor.role === "system" ? [] : findReadOnlyChanges(descriptor, versions);

		return paths.length === 0
			? Result.ok(undefined)
			: Result.err(
					new EntryValidationError({
						message: `Fields which cannot be edited were changed: ${paths.join(", ")}.`,
						issues: paths.map((path) => {
							return { path, reason: { code: "read-only" } };
						}),
					}),
				);
	}

	/**
	 * After the entry was published, or deleted: failing here must not look as if that had failed. Returns whether the
	 * draft is gone - if not, it stays in the list of drafts, where it can be discarded.
	 */
	async function deletePublishedDraft(ref: Ref): Promise<boolean> {
		try {
			await storage.deleteRef(ref);

			return true;
		} catch (error) {
			logger.error(`Deleting the draft "${ref}" failed, after its entry was changed.`, error);

			return false;
		}
	}

	async function readStoredReview(revision: Revision): Promise<StoredReview | undefined> {
		const data = await storage.read(revision, reviewPath);

		return v.is(StoredReviewSchema, data) ? data : undefined;
	}

	/** `path` is the one of the entry. */
	async function loadReview(revision: Revision, path: string): Promise<Review | undefined> {
		const [stored, data] = await Promise.all([
			readStoredReview(revision),
			storage.read(revision, path),
		]);

		return stored != null ? toReview(stored, data) : undefined;
	}

	/** Adds a decision to the review which was requested. */
	function decide(
		params: { target: EntryTarget; revision: Revision; actor: Actor },
		action: "approve" | "request-changes",
		getDecision: (by: Author, data: unknown) => NonNullable<StoredReview["decision"]>,
	): Promise<Result<Revision, WriteError>> {
		const { target, revision, actor } = params;

		if (!canPublish(actor)) {
			return Promise.resolve(Result.err(createForbiddenError()));
		}

		const author = getAuthor(actor);

		return updateReview({
			target,
			revision,
			author,
			action,
			getReview: (current, data) =>
				current != null
					? Result.ok({ ...current, decision: getDecision(author, data) })
					: Result.err(
							new EntryNotFoundError({
								code: "no-review",
								message: "No review was requested for this draft.",
							}),
						),
		});
	}

	/** Commits a change to the review on top of the draft, which must not have changed since `revision`. */
	async function updateReview(params: {
		target: EntryTarget;
		revision: Revision;
		author: Author;
		/** The new review, or `null` to delete it. */
		getReview: (
			current: StoredReview | undefined,
			data: unknown,
		) => Result<StoredReview | null, WriteError>;
		action: "approve" | "request-changes" | "request-review" | "withdraw-review";
	}): Promise<Result<Revision, WriteError>> {
		const { target, revision, author, getReview, action } = params;
		const resolved = resolveTarget(config, target);

		if (resolved.isErr()) {
			return resolved;
		}

		const ref = getDraftRef(draftRefPrefix, resolved.value);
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

		if (action === "approve" || action === "request-review") {
			const validated = validate(descriptor.schema, data);

			if (validated.isErr()) {
				return validated;
			}
		}

		const review = getReview(await readStoredReview(draftHead), data);

		if (review.isErr()) {
			return review;
		}

		const result = await storage.commit({
			ref,
			expectedRevision: draftHead,
			changes: [
				review.value != null
					? { type: "put", path: reviewPath, data: review.value }
					: { type: "delete", path: reviewPath },
			],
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
		actor: Actor;
		/** Whether to merge changes someone else made since `revision`. */
		canMerge: boolean;
		isNew?: boolean;
	}): Promise<Result<SaveResult, WriteError>> {
		const { target, revision, actor, canMerge, isNew = false } = params;
		const author = getAuthor(actor);
		const resolved = resolveTarget(config, target);

		if (resolved.isErr()) {
			return resolved;
		}

		const { descriptor, path } = resolved.value;
		const data = addSectionIds(descriptor, params.data);
		const ref = getDraftRef(draftRefPrefix, resolved.value);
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

			/** Also if it did when the editor was opened, where the id was not known yet. */
			if (isNew && current !== undefined) {
				return Result.err(entryExistsError());
			}

			if (!isDeepStrictEqual(loaded, current)) {
				if (loaded === undefined) {
					return Result.err(entryExistsError());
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

			if (hasReadOnlyFields(descriptor)) {
				const published =
					draftHead != null
						? // oxlint-disable-next-line no-await-in-loop
							await storage.read(await getPublishedBase(revision, draftHead), path)
						: undefined;
				const checked = checkReadOnlyFields(resolved.value, actor, {
					data: merged ?? data,
					previous: published ?? current,
				});

				if (checked.isErr()) {
					return checked;
				}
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
		async list(options) {
			const refs = await storage.listRefs(draftRefPrefix, options);
			const drafts: Array<Draft> = [];

			for (const { ref, revision } of refs) {
				const target = parseDraftRef(draftRefPrefix, ref);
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
				storage.resolve(getDraftRef(draftRefPrefix, resolved.value)),
			]);

			const [publishedData, draftData, review] = await Promise.all([
				storage.read(published, path),
				draft != null ? storage.read(draft, path) : undefined,
				draft != null ? loadReview(draft, path) : undefined,
			]);

			return {
				published: { revision: published, data: publishedData },
				draft: draft != null ? { revision: draft, data: draftData, review } : undefined,
			};
		},

		save: (params) => saveDraft({ ...params, canMerge: true }),

		async publish({ target, data: input, revision, actor, locale, isNew = false }) {
			if (!canPublish(actor)) {
				return Result.err(createForbiddenError());
			}

			const author = getAuthor(actor);
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			const { descriptor, path, getLabel } = resolved.value;
			const ref = getDraftRef(draftRefPrefix, resolved.value);
			const draftHead = await storage.resolve(ref);

			if (
				isNew &&
				(await storage.read(draftHead ?? (await resolvePublished()), path)) !== undefined
			) {
				return Result.err(entryExistsError());
			}

			if (draftHead != null && draftHead !== revision) {
				/** Without changes of their own, there is nothing to merge: only the new version has to be seen. */
				return Result.err(input === undefined ? draftChangedError() : publishConflictError());
			}

			const latest =
				input === undefined && draftHead != null ? await storage.read(draftHead, path) : input;

			if (latest === undefined) {
				return Result.err(
					new EntryNotFoundError({
						code: "no-draft",
						message: "There is no draft to publish. Save a draft first.",
					}),
				);
			}

			const data = addSectionIds(descriptor, latest);

			const base = await getPublishedBase(revision, draftHead);
			const published = await storage.read(base, path);
			const isPublished = published !== undefined;

			if (hasReadOnlyFields(descriptor)) {
				const checked = checkReadOnlyFields(resolved.value, actor, {
					data,
					previous:
						published ?? (draftHead != null ? await storage.read(draftHead, path) : undefined),
				});

				if (checked.isErr()) {
					return checked;
				}
			}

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
						actor,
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

			return draftHead != null && !(await deletePublishedDraft(ref))
				? Result.ok({ ...result.value, draft: { revision: draftHead } })
				: result;
		},

		getReview({ target, revision }) {
			const resolved = resolveTarget(config, target);

			return resolved.isOk()
				? loadReview(revision, resolved.value.path)
				: Promise.resolve(undefined);
		},

		requestReview({ target, revision, actor, now = new Date() }) {
			const author = getAuthor(actor);

			return updateReview({
				target,
				revision,
				author,
				getReview: () => Result.ok({ requestedBy: author, requestedAt: now.toISOString() }),
				action: "request-review",
			});
		},

		approve({ now = new Date(), ...params }) {
			return decide(params, "approve", (by, data) => {
				return {
					status: "approved",
					by,
					at: now.toISOString(),
					contentHash: getContentHash(data),
				};
			});
		},

		requestChanges({ now = new Date(), note, ...params }) {
			return decide(params, "request-changes", (by) => {
				return { status: "changes-requested", by, at: now.toISOString(), note };
			});
		},

		async withdrawReview({ target, revision, actor }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			/** Nothing to withdraw - e.g. someone else withdrew it already. */
			if (
				(await storage.resolve(getDraftRef(draftRefPrefix, resolved.value))) === revision &&
				(await readStoredReview(revision)) == null
			) {
				return Result.ok(revision);
			}

			return updateReview({
				target,
				revision,
				author: getAuthor(actor),
				getReview: () => Result.ok(null),
				action: "withdraw-review",
			});
		},

		async discard({ target, revision }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			const ref = getDraftRef(draftRefPrefix, resolved.value);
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

			const ref = getDraftRef(draftRefPrefix, resolved.value);
			const draftHead = await storage.resolve(ref);

			if (draftHead != null && draftHead !== revision) {
				return Result.err(draftChangedError());
			}

			const base = await getPublishedBase(revision, draftHead);

			/** An entry which only exists as a draft is removed by discarding the draft. */
			if ((await storage.read(base, resolved.value.path)) === undefined) {
				if (draftHead == null) {
					return Result.err(
						new EntryNotFoundError({
							code: "not-found",
							message: "There is no entry with this id.",
						}),
					);
				}

				await storage.deleteRef(ref);

				return Result.ok(undefined);
			}

			const result = await writer.remove({ target, since: base, author: getAuthor(actor) });

			if (result.isOk() && draftHead != null) {
				await deletePublishedDraft(ref);
			}

			return result;
		},
	};

	return drafts;
}
