<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { getSummary } from "../../../editor/public.ts";
import { GripVertical, Trash2 } from "@lucide/vue";
import { NodeViewWrapper, nodeViewProps } from "@tiptap/vue-3";

import { useBlockComponents } from "../../block-form.ts";
import BlockEditorForm from "./block-editor-form.vue";
import BlockEditorPreview from "./block-editor-preview.vue";
import CollapsibleItem from "./collapsible-item.vue";
import IconTooltip from "./icon-tooltip.vue";
import { useBlock } from "./use-block.ts";
import { useEntryEditor } from "./use-entry-editor.ts";

/** A custom block between the paragraphs of rich text. */
const props = defineProps(nodeViewProps);

const { state } = useEntryEditor();
const { block, attributes, hasErrors, isNew } = useBlock(props);

/** Collapsed at first, so that the text around blocks can be read, unless it was just inserted. */
const isCollapsed = shallowRef(!isNew);
const { name } = props.node.type;
const components = useBlockComponents(() => name);
const hasPreview = computed(() => components.value.preview != null);
const summary = computed(() =>
	hasPreview.value
		? undefined
		: getSummary(block.fields, attributes.value, state.value.referenceOptions),
);
</script>

<template>
	<!-- The form is in English, unlike the text around it. -->
	<NodeViewWrapper lang="en-GB" dir="ltr" class="not-prose block" :data-selected="selected">
		<div contenteditable="false">
			<CollapsibleItem
				:label="block.label"
				:summary="summary"
				:is-collapsed="isCollapsed"
				:has-errors="hasErrors"
				@toggle="isCollapsed = !isCollapsed"
			>
				<template #handle>
					<span data-drag-handle class="icon-button drag-handle">
						<GripVertical aria-hidden="true" />
					</span>
				</template>
				<template #actions>
					<IconTooltip v-slot="{ trigger }" :label="`Remove ${block.label}`">
						<button
							v-bind="trigger"
							type="button"
							:aria-label="`Remove ${block.label}`"
							class="icon-button"
							@click="deleteNode"
						>
							<Trash2 aria-hidden="true" />
						</button>
					</IconTooltip>
				</template>
				<template v-if="hasPreview" #preview><BlockEditorPreview :name="name" /></template>
				<BlockEditorForm :name="name" />
			</CollapsibleItem>
		</div>
	</NodeViewWrapper>
</template>

<style scoped>
.block {
	margin-block: 1rem;
	border-radius: var(--radius);
}

.block[data-selected="true"] {
	outline: 2px solid var(--ring);
}
</style>
