import { randomUUID } from "node:crypto";

import { Result } from "better-result";
import * as v from "valibot";

import { type Actor, canPublish, getAuthor } from "./auth/types.ts";
import type { Drafts } from "./drafts.ts";
import type { Config } from "./schema/config.ts";
import {
	type Author,
	type Change,
	type ContentStorage,
	type Ref,
	type Revision,
	defaultRefPrefix,
	resolvePublished,
} from "./storage/types.ts";
import {
	EntryNotFoundError,
	type EntryTarget,
	type ResolvedTarget,
	resolveTarget,
} from "./target.ts";
import { EntryConflictError, type WriteError, createForbiddenError } from "./writer.ts";

/**
 * Comments of all entries are on a ref of their own, which is never merged: they are not part of a draft, so they stay when
 * it is published, or discarded, and commenting does not get in the way of someone who is editing. Only this directory of
 * the ref is used. Everything else on it is the content from when the ref was created.
 */
export function getCommentsRef(storage: Pick<ContentStorage, "refPrefix">): Ref {
	return `${storage.refPrefix ?? defaultRefPrefix}comments`;
}

const commentsPath = ".cms/comments";

const AuthorSchema = v.object({ name: v.string(), email: v.string() });

/** One file each, so that comments which are added at the same time do not conflict. */
const StoredCommentSchema = v.object({
	text: v.string(),
	field: v.optional(v.string()),
	author: AuthorSchema,
	at: v.string(),
	resolved: v.optional(v.object({ by: AuthorSchema, at: v.string() })),
});

type StoredComment = v.InferOutput<typeof StoredCommentSchema>;

export interface Comment extends StoredComment {
	id: string;
	/** What it is about, see `getCommentFields()`. The whole entry without it. */
	field?: string;
	/** An iso date-time. */
	at: string;
	/** Set once it is dealt with. */
	resolved?: { by: Author; at: string };
}

interface CommentParams {
	target: EntryTarget;
	id: string;
	actor: Actor;
}

/** For everyone who can sign in. Comments are not public, but anyone who can read the repository can read them. */
export interface Comments {
	/** The oldest first. */
	list: (target: EntryTarget) => Promise<Array<Comment>>;
	add: (params: {
		target: EntryTarget;
		text: string;
		field?: string;
		actor: Actor;
		now?: Date;
	}) => Promise<Result<Comment, WriteError>>;
	resolve: (params: CommentParams & { now?: Date }) => Promise<Result<void, WriteError>>;
	reopen: (params: CommentParams) => Promise<Result<void, WriteError>>;
	/** Only for whoever wrote it, and for editors. */
	remove: (params: CommentParams) => Promise<Result<void, WriteError>>;
	/** After an entry was deleted, so that a new one with the same id starts without comments. */
	removeAll: (params: { target: EntryTarget; actor: Actor }) => Promise<Result<void, WriteError>>;
}

export function canRemoveComment(comment: Comment, actor: Actor): boolean {
	return canPublish(actor) || comment.author.email === actor.identity.email;
}

/** Only for resolved targets, like `getDraftRef()`. */
function getDirectory({ target }: ResolvedTarget): string {
	return target.kind === "collection"
		? `${commentsPath}/collections/${target.collection}/${target.id}`
		: `${commentsPath}/singletons/${target.singleton}`;
}

const CommentIdSchema = v.pipe(v.string(), v.uuid());

export function createComments(params: {
	config: Config;
	storage: ContentStorage;
	drafts: Pick<Drafts, "load">;
}): Comments {
	const { config, storage, drafts } = params;

	const commentsRef = getCommentsRef(storage);

	async function read(
		revision: Revision,
		directory: string,
		id: string,
	): Promise<Comment | undefined> {
		const data = await storage.read(revision, `${directory}/${id}`);

		return v.is(StoredCommentSchema, data) ? { ...data, id } : undefined;
	}

	/** Commits on top of the latest comments, again if someone else comments on any entry at the same time. */
	async function commit(
		resolved: ResolvedTarget,
		actor: Actor,
		getChanges: (
			revision: Revision,
			directory: string,
		) => Promise<Result<ReadonlyArray<Change>, WriteError>>,
	): Promise<Result<void, WriteError>> {
		const { target } = resolved;
		const label =
			target.kind === "collection" ? `${target.collection}/${target.id}` : target.singleton;

		for (let attempt = 1; attempt <= 5; attempt++) {
			// oxlint-disable-next-line no-await-in-loop
			const head = await storage.resolve(commentsRef);
			// oxlint-disable-next-line no-await-in-loop
			const revision = head ?? (await resolvePublished(storage));
			// oxlint-disable-next-line no-await-in-loop
			const changes = await getChanges(revision, getDirectory(resolved));

			if (changes.isErr()) {
				return changes;
			}

			if (changes.value.length === 0) {
				return Result.ok(undefined);
			}

			// oxlint-disable-next-line no-await-in-loop
			if (head == null && (await storage.createRef(commentsRef, revision)).isErr()) {
				continue;
			}

			// oxlint-disable-next-line no-await-in-loop
			const result = await storage.commit({
				ref: commentsRef,
				expectedRevision: revision,
				changes: changes.value,
				message: config.commitMessage({ action: "comment", label }),
				author: getAuthor(actor),
			});

			if (result.isOk()) {
				return Result.ok(undefined);
			}
		}

		return Result.err(
			new EntryConflictError({
				code: "try-again",
				message: "Comments are changing too quickly to save. Please try again.",
			}),
		);
	}

	/** Changes one comment. Without a change, there is nothing to do, e.g. since it was resolved already. */
	async function update(
		{ target, id, actor }: CommentParams,
		getChange: (comment: Comment, path: string) => Result<Change | undefined, WriteError>,
	): Promise<Result<void, WriteError>> {
		const resolved = resolveTarget(config, target);

		if (resolved.isErr()) {
			return resolved;
		}

		return commit(resolved.value, actor, async (revision, directory) => {
			/** Checked first, since it becomes part of a path. */
			const comment = v.is(CommentIdSchema, id) ? await read(revision, directory, id) : undefined;

			if (comment == null) {
				return Result.err(
					new EntryNotFoundError({
						code: "no-comment",
						message: "There is no comment with this id.",
					}),
				);
			}

			const change = getChange(comment, `${directory}/${id}`);

			return change.isErr() ? change : Result.ok(change.value != null ? [change.value] : []);
		});
	}

	function put(path: string, { id: _, ...data }: Comment): Result<Change, WriteError> {
		return Result.ok({ type: "put", path, data: data satisfies StoredComment });
	}

	return {
		async list(target) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				throw resolved.error;
			}

			const revision = await storage.resolve(commentsRef);

			if (revision == null) {
				return [];
			}

			const directory = getDirectory(resolved.value);
			const ids = await storage.list(revision, directory);
			const comments = await Promise.all(ids.map((id) => read(revision, directory, id)));

			return comments
				.filter((comment) => comment != null)
				.toSorted((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
		},

		async add({ target, text, field, actor, now = new Date() }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			const { published, draft } = await drafts.load(target);

			if (published.data === undefined && draft?.data === undefined) {
				return Result.err(
					new EntryNotFoundError({
						code: "not-found",
						message: "There is no entry with this id.",
					}),
				);
			}

			const id = randomUUID();
			const comment = { id, text, field, author: getAuthor(actor), at: now.toISOString() };

			const result = await commit(resolved.value, actor, (_revision, directory) =>
				Promise.resolve(put(`${directory}/${id}`, comment).map((change) => [change])),
			);

			return result.map(() => comment);
		},

		resolve({ now = new Date(), ...params }) {
			return update(params, (comment, path) =>
				comment.resolved == null
					? put(path, {
							...comment,
							resolved: { by: getAuthor(params.actor), at: now.toISOString() },
						})
					: Result.ok(undefined),
			);
		},

		reopen(params) {
			return update(params, ({ resolved, ...comment }, path) =>
				resolved != null ? put(path, comment) : Result.ok(undefined),
			);
		},

		remove(params) {
			return update(params, (comment, path) =>
				canRemoveComment(comment, params.actor)
					? Result.ok({ type: "delete", path })
					: Result.err(createForbiddenError()),
			);
		},

		async removeAll({ target, actor }) {
			const resolved = resolveTarget(config, target);

			if (resolved.isErr()) {
				return resolved;
			}

			return commit(resolved.value, actor, async (revision, directory) =>
				Result.ok(
					(await storage.list(revision, directory)).map((id) => {
						return { type: "delete", path: `${directory}/${id}` };
					}),
				),
			);
		},
	};
}
