import type { CommentSummary } from "../summaries.ts";
import {
	type ApiError,
	type ApiResult,
	type EditorTarget,
	type EntryComments,
	createEntryClient,
} from "./client.ts";
import { type Store, createStore } from "./store.ts";

export interface CommentsState {
	/** The oldest first. `undefined` until they are loaded. */
	comments: ReadonlyArray<CommentSummary> | undefined;
	/** Whether a change is being saved. */
	isBusy: boolean;
	/** Of the last request. `network` without a connection. */
	error: ApiError | { code: "network" } | undefined;
}

/** Changes resolve with whether they were saved, and do nothing while another one is. None of them throw, see `error`. */
export interface CommentsActions {
	load: () => Promise<void>;
	/** `field` is a path of `getCommentFields()`. Without it, the comment is about the whole entry. */
	add: (comment: { text: string; field?: string }) => Promise<boolean>;
	/** Once a comment is dealt with. */
	resolve: (id: string) => Promise<boolean>;
	reopen: (id: string) => Promise<boolean>;
	/** Only for comments with `canRemove`. */
	remove: (id: string) => Promise<boolean>;
}

export interface CommentsStore extends CommentsActions, Store<CommentsState> {}

/**
 * The comments on an entry, without any ui, and for any framework. Separate from the state of the editor, since comments
 * are saved right away, and stay when a draft is published.
 */
export function createCommentsStore(target: EditorTarget): CommentsStore {
	const client = createEntryClient(target);
	const { getState, subscribe, update } = createStore<CommentsState>({
		comments: undefined,
		isBusy: false,
		error: undefined,
	});
	/** Only the last request counts, e.g. if a comment is added while they still load. */
	let latest = 0;

	async function send(request: () => Promise<ApiResult<EntryComments>>): Promise<boolean> {
		latest += 1;
		const current = latest;
		const result = await request().catch(() => {
			return { ok: false as const, error: { code: "network" as const } };
		});

		if (current === latest) {
			update({
				isBusy: false,
				...(result.ok
					? { comments: result.data.comments, error: undefined }
					: { error: result.error }),
			});
		}

		return result.ok;
	}

	function change(request: () => Promise<ApiResult<EntryComments>>): Promise<boolean> {
		if (getState().isBusy) {
			return Promise.resolve(false);
		}

		update({ isBusy: true, error: undefined });

		return send(request);
	}

	return {
		getState,
		subscribe,
		async load() {
			/** Would drop the result of the change, which has all comments too. */
			if (!getState().isBusy) {
				await send(() => client.loadComments());
			}
		},
		add: (comment) => change(() => client.addComment(comment)),
		resolve: (id) => change(() => client.resolveComment(id)),
		reopen: (id) => change(() => client.reopenComment(id)),
		remove: (id) => change(() => client.removeComment(id)),
	};
}
