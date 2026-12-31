<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { getBlockText } from "../../../editor/public.ts";
import { NodeViewWrapper, nodeViewProps } from "@tiptap/vue-3";
import { Button } from "@ui-sdk/vue/button";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/vue/popover";

import { useBlockEditorComponents } from "../../block-form.ts";
import BlockEditorForm from "./block-editor-form.vue";
import BlockEditorPreview from "./block-editor-preview.vue";
import { useBlock } from "./use-block.ts";

/** A custom block within a line of text, whose fields are in a popover. */
const props = defineProps(nodeViewProps);

const { block, node, attributes, hasErrors, isNew } = useBlock(props);
const { name } = props.node.type;
const components = useBlockEditorComponents(() => name);
const text = computed(() => getBlockText(block, attributes.value));

/** Not in the editor, nor the form of the entry, which it would submit. */
const container = document.body;
const isOpen = shallowRef(false);

onMounted(() => {
	if (isNew) {
		/** Tiptap focuses the editor in the next frame, and the popover closes when focus leaves it. */
		requestAnimationFrame(() => {
			isOpen.value = true;
		});
	}
});

/** The popover cannot do this, since rich text fields in it are only added in the next tick. */
const form = useTemplateRef("form");
watch(form, (element) => {
	if (element != null) {
		requestAnimationFrame(() => {
			element
				.querySelector<HTMLElement>("input:not([type=hidden]), textarea, .ProseMirror")
				?.focus();
		});
	}
});

function close(): void {
	isOpen.value = false;
	/** Continue to write after the block. */
	props.editor.commands.focus((props.getPos() ?? 0) + node.value.nodeSize);
}

function remove(): void {
	props.deleteNode();
	props.editor.commands.focus();
}
</script>

<template>
	<NodeViewWrapper as="span" class="not-prose">
		<Popover v-model:open="isOpen" :container="container">
			<PopoverTrigger
				class="trigger"
				:aria-label="text === '' ? block.label : `${block.label}: ${text}`"
				:data-selected="selected"
				:data-invalid="hasErrors"
				:data-preview="components.preview != null"
			>
				<BlockEditorPreview :name="name">
					<span class="text">{{ text === "" ? block.label : text }}</span>
				</BlockEditorPreview>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				:aria-label="block.label"
				initial-focus="none"
				final-focus="none"
			>
				<form ref="form" class="popover-form" novalidate @submit.prevent="close">
					<BlockEditorForm :name="name" />
					<div class="popover-actions">
						<Button @click="remove">Remove</Button>
						<Button type="submit" data-variant="solid">Done</Button>
					</div>
				</form>
			</PopoverContent>
		</Popover>
	</NodeViewWrapper>
</template>

<style scoped>
.trigger {
	display: inline-flex;
	block-size: 1.5rem;
	margin-inline: 0.125rem;
	padding: 0 0.5rem;
	max-inline-size: 15rem;
	font-size: 0.75rem;
	vertical-align: baseline;
}

.trigger[data-preview="true"] {
	display: inline-block;
	block-size: auto;
	margin: 0;
	padding: 0;
	max-inline-size: 100%;
	border-color: transparent;
	background: none;
	font: inherit;
	white-space: normal;
}

.trigger .text {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.trigger[data-invalid="true"] {
	border-color: var(--danger-subtle-fg);
}

.trigger[data-selected="true"] {
	outline: 2px solid var(--ring);
}
</style>
