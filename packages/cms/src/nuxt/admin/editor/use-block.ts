import { type BlockStorage, getBlockIssues } from "../../../editor/public.ts";
import type { Block } from "../../../schema/public.ts";
import type { NodeViewProps } from "@tiptap/core";
import { computed, type ComputedRef, toRaw } from "vue";

import { useEntryEditor } from "./use-entry-editor.ts";

/** A custom block in rich text, from the props of its node view. */
export function useBlock(props: Pick<NodeViewProps, "extension" | "node">): {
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
