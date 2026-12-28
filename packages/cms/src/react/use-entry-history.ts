import { useState, useSyncExternalStore } from "react";

import type { EditorTarget } from "../editor/client.ts";
import {
	type EntryHistoryActions,
	type EntryHistoryState,
	createEntryHistoryStore,
} from "../editor/entry-history.ts";

/**
 * The published versions of an entry, see `createEntryHistoryStore()`. Call `load()` once they are needed. The target is
 * only read once.
 */
export function useEntryHistory(target: EditorTarget): EntryHistoryActions & EntryHistoryState {
	const [store] = useState(() => createEntryHistoryStore(target));
	const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
	const { getState, subscribe, ...actions } = store;

	return { ...state, ...actions };
}
