import {
	type BlockForm,
	type BlockStorage,
	type Path,
	getBlockIssues,
	getIn,
	setBlockValue,
} from "../../../editor/public.ts";
import type { Block } from "../../../schema/public.ts";
import { mediaCollectionName } from "../../../shared/media-collection-name.ts";
import type { NodeViewProps } from "@tiptap/core";
import { computed, type ComputedRef, toRaw } from "vue";

import { provideBlockForm } from "../../block-form.ts";
import { type Form, provideForm, useEntryEditor } from "./use-entry-editor.ts";

/** Provides the form of a block, whose data is at `path` in the form around it. */
export function useBlockFormOf(
	{ getIssues, getValue, setValue }: Form,
	{ block, path }: { block: () => BlockForm["block"]; path: () => Path },
): void {
	const { state } = useEntryEditor();

	provideBlockForm({
		block,
		data: () => getValue(path()),
		path,
		onChange(data) {
			setValue(path(), data);
		},
		locale: () => state.value.locale,
		issues: getIssues,
		showIssues: () => state.value.showIssues,
		media: () => state.value.referenceOptions[mediaCollectionName] ?? [],
	});
}

/** A custom block in rich text, from the props of its node view. Provides its form, which is one of its own. */
export function useBlock(props: Pick<NodeViewProps, "extension" | "node" | "updateAttributes">): {
	block: Block;
	node: ComputedRef<NodeViewProps["node"]>;
	attributes: ComputedRef<Record<string, unknown>>;
	hasErrors: ComputedRef<boolean>;
	/** Whether it was just inserted. */
	isNew: boolean;
} {
	const { state } = useEntryEditor();
	const { block } = props.extension.options as { block: Block };
	const storage = props.extension.storage as BlockStorage;
	const isNew = storage.openNext;
	storage.openNext = false;

	/**
	 * Tiptap makes the props of node views reactive, including what is in them. But prosemirror compares objects, and e.g.
	 * returns the wrong size for a proxy of a node, and proxies cannot be cloned when duplicating items.
	 */
	const node = computed(() => toRaw(props.node));
	const attributes = computed(() => node.value.attrs as Record<string, unknown>);

	const form = provideForm({
		getValue: (path) => getIn(attributes.value, path),
		setValue(path, value) {
			props.updateAttributes(setBlockValue(block, attributes.value, path, value));
		},
		getIssues: () => getBlockIssues(block, attributes.value),
	});
	useBlockFormOf(form, { block: () => block, path: () => [] });

	return {
		block,
		node,
		attributes,
		hasErrors: computed(
			() => state.value.showIssues && getBlockIssues(block, attributes.value).size > 0,
		),
		isNew,
	};
}
