import {
	type Component,
	computed,
	type ComputedRef,
	inject,
	type InjectionKey,
	provide,
	watch,
} from "vue";

import {
	type BlockForm,
	type IssuesByPath,
	type Option,
	type Path,
	createBlockForm,
	expectBlock,
} from "../editor/public.ts";

/** Components of the app for a custom block, or section. All of them use `useBlockForm()`. */
export interface BlockComponents {
	/** Replaces the default form. */
	form?: Component;
	/**
	 * What is shown in place of the form while it is closed: in the text, for inline blocks, which is part of a button, so
	 * it must not be interactive itself, and below the header of other blocks.
	 */
	preview?: Component;
}

/** By the name of the block. */
export type EditorBlocks = Readonly<Record<string, BlockComponents>>;

export const editorBlocksKey: InjectionKey<EditorBlocks> = Symbol("block editors");

export function useBlockComponents(getName: () => string): ComputedRef<BlockComponents> {
	const editors = inject(editorBlocksKey, {});

	return computed(() => {
		const name = getName();

		return Object.hasOwn(editors, name) ? editors[name]! : {};
	});
}

const blockFormKey: InjectionKey<ComputedRef<BlockForm>> = Symbol("block form");

/** Provides the form of a custom block, or section, to all components below. */
export function provideBlockForm(params: {
	block: () => BlockForm["block"];
	/** As stored. */
	data: () => unknown;
	/** Where the data is in the form around the block. */
	path: () => Path;
	onChange: (data: unknown) => void;
	locale: () => string | undefined;
	issues: () => IssuesByPath;
	showIssues: () => boolean;
	media: () => ReadonlyArray<Option>;
}): ComputedRef<BlockForm> {
	/** Components can change the block more than once before they render again. */
	let latest = params.data();
	watch(
		params.data,
		(data) => {
			latest = data;
		},
		{ flush: "sync" },
	);

	const form = computed(() =>
		createBlockForm({
			block: params.block(),
			data: params.data(),
			getLatestData: () => latest,
			onChange(next) {
				latest = next;
				params.onChange(next);
			},
			path: params.path(),
			locale: params.locale(),
			issues: params.issues(),
			showIssues: params.showIssues(),
			media: params.media(),
		}),
	);

	provide(blockFormKey, form);

	return form;
}

export function injectBlockForm(): ComputedRef<BlockForm> {
	const form = inject(blockFormKey, undefined);

	if (form == null) {
		throw new Error("`useBlockForm()` only works in the editor of a custom block.");
	}

	return form;
}

type BlockFormValues<TBlock extends BlockForm["block"]> = Pick<
	BlockForm<TBlock>,
	"block" | "isTranslationMissing" | "issues" | "locale" | "showIssues" | "value"
>;

/** Like `BlockForm`, with refs for everything that changes. */
export type BlockFormRefs<TBlock extends BlockForm["block"]> = {
	[TKey in keyof BlockFormValues<TBlock>]: ComputedRef<BlockFormValues<TBlock>[TKey]>;
} & Omit<BlockForm<TBlock>, keyof BlockFormValues<TBlock>>;

/**
 * The form of the custom block, or section, around the component. Pass the block from the config, which its types come
 * from, or nothing in components for any block.
 */
export function useBlockForm<TBlock extends BlockForm["block"] = BlockForm["block"]>(
	block?: TBlock,
): BlockFormRefs<TBlock> {
	const context = injectBlockForm();
	const form = computed(() => expectBlock(context.value, block));

	return {
		block: computed(() => form.value.block),
		value: computed(() => form.value.value),
		issues: computed(() => form.value.issues),
		showIssues: computed(() => form.value.showIssues),
		locale: computed(() => form.value.locale),
		isTranslationMissing: computed(() => form.value.isTranslationMissing),
		update: (getValue) => {
			form.value.update(getValue);
		},
		setValue: (path, value) => {
			form.value.setValue(path, value);
		},
		getMedia: (id) => form.value.getMedia(id),
		addTranslation: () => {
			form.value.addTranslation();
		},
		getFieldPath: (path) => form.value.getFieldPath(path),
	};
}
