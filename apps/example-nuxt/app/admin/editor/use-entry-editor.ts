import {
	type EntryEditorActions,
	type EntryEditorOptions,
	type EntryEditorState,
	type TextLanguage,
	createEntryEditorStore,
} from "@acdh-oeaw/cms/editor";
import type { ComputedRef, InjectionKey, ShallowRef } from "vue";

export interface EntryEditorContext {
	/** Replaced with every change. */
	state: Readonly<ShallowRef<EntryEditorState>>;
	actions: EntryEditorActions;
}

const editorKey: InjectionKey<EntryEditorContext> = Symbol("entry editor");

/** The state of the editor, for all components below. Only works in the browser. */
export function provideEntryEditor(options: EntryEditorOptions): EntryEditorContext {
	const store = createEntryEditorStore(options);
	const state = shallowRef(store.getState());

	const unsubscribe = store.subscribe(() => {
		state.value = store.getState();
	});
	const disconnect = store.connect();

	onScopeDispose(() => {
		unsubscribe();
		disconnect();
	});

	const context = { state, actions: store };
	provide(editorKey, context);

	return context;
}

export function useEntryEditor(): EntryEditorContext {
	return inject(editorKey)!;
}

/** What translated text is written in, for spell checking, and the direction of the text. */
export const textLanguageKey: InjectionKey<ComputedRef<TextLanguage | undefined>> =
	Symbol("text language");
