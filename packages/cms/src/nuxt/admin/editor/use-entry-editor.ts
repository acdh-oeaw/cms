import {
	type EntryEditorActions,
	type EntryEditorOptions,
	type EntryEditorState,
	type IssuesByPath,
	type Path,
	type TextLanguage,
	createEntryEditorStore,
} from "../../../editor/public.ts";
import {
	computed,
	type ComputedRef,
	inject,
	type InjectionKey,
	onScopeDispose,
	provide,
	type ShallowRef,
} from "vue";

import { useStore } from "./use-store.ts";

export interface EntryEditorContext {
	/** Replaced with every change. */
	state: Readonly<ShallowRef<EntryEditorState>>;
	actions: EntryEditorActions;
}

/** What fields are part of: the entry, or a block in rich text, whose values are not in the data of the entry. */
export interface Form {
	getValue: (path: Path) => unknown;
	setValue: (path: Path, value: unknown) => void;
	/** Empty until the editor tried to save, rather than while they are still typing. */
	issues: ComputedRef<IssuesByPath>;
	/** Including the ones which are not shown yet. */
	getIssues: () => IssuesByPath;
}

const formKey: InjectionKey<Form> = Symbol("form");

const editorKey: InjectionKey<EntryEditorContext> = Symbol("entry editor");

/** The state of the editor, for all components below. Only works in the browser. */
export function provideEntryEditor(options: EntryEditorOptions): EntryEditorContext {
	const store = createEntryEditorStore(options);
	const state = useStore(store);
	onScopeDispose(store.connect());

	const context = { state, actions: store };
	provide(editorKey, context);
	provideForm(
		{
			getValue: (path) => state.value.getValue(path),
			setValue: (path, value) => {
				store.setValue(path, value);
			},
			getIssues: () => state.value.issues,
		},
		context,
	);

	return context;
}

export function useEntryEditor(): EntryEditorContext {
	return inject(editorKey)!;
}

/** For all fields below. */
export function provideForm(
	form: Pick<Form, "getIssues" | "getValue" | "setValue">,
	{ state } = useEntryEditor(),
): Form {
	const { getValue, setValue, getIssues } = form;
	const context: Form = {
		getValue,
		setValue,
		getIssues,
		issues: computed(() => (state.value.showIssues ? getIssues() : new Map())),
	};
	provide(formKey, context);

	return context;
}

export function useForm(): Form {
	return inject(formKey)!;
}

/** What translated text is written in, for spell checking, and the direction of the text. */
export const textLanguageKey: InjectionKey<ComputedRef<TextLanguage | undefined>> =
	Symbol("text language");
