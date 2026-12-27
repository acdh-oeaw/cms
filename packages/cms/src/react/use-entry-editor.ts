import { useEffect, useState, useSyncExternalStore } from "react";

import {
	type EntryEditor,
	type EntryEditorOptions,
	createEntryEditorStore,
} from "../editor/entry-editor.ts";

/**
 * The state of the editor for an entry, see `createEntryEditorStore()`. Only works in the browser, so do not render components
 * which use it on the server. The options are only read once.
 */
export function useEntryEditor(options: EntryEditorOptions): EntryEditor {
	const [editor] = useState(() => createEntryEditorStore(options));
	const state = useSyncExternalStore(editor.subscribe, editor.getState);

	useEffect(() => editor.connect(), [editor]);

	const { getState, subscribe, connect, ...actions } = editor;

	return { ...state, ...actions };
}
