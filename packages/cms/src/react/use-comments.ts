import { useEffect, useState, useSyncExternalStore } from "react";

import type { EditorTarget } from "../editor/client.ts";
import {
	type CommentsActions,
	type CommentsState,
	createCommentsStore,
} from "../editor/comments.ts";

/** Loads, and changes, the comments on an entry, see `createCommentsStore()`. The target is only read once. */
export function useComments(target: EditorTarget): CommentsActions & CommentsState {
	const [store] = useState(() => createCommentsStore(target));
	const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

	useEffect(() => {
		void store.load();
	}, [store]);

	const { getState, subscribe, ...actions } = store;

	return { ...state, ...actions };
}
