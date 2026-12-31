<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { ChevronDown, CircleAlert } from "@lucide/vue";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/vue/collapsible";

import StatusBadge from "../status-badge.vue";

/** An item of a list, or a block in rich text, with everything else about it in its header. */
const props = defineProps<{
	label: string;
	/** Shown instead of the content. */
	summary: string | undefined;
	isCollapsed: boolean;
	/** The errors in the content are hidden with it. */
	hasErrors: boolean;
	/** The dot path of the item, to expand it for a field in it, see `focusField()`. */
	path?: string;
}>();
const emit = defineEmits<{ toggle: [] }>();

/** Only rendered once it is needed, since e.g. rich text editors are slow to create, and kept afterwards. */
const wasExpanded = shallowRef(!props.isCollapsed);
watch(
	() => props.isCollapsed,
	(isCollapsed) => {
		wasExpanded.value ||= !isCollapsed;
	},
);
</script>

<template>
	<Collapsible class="item" :open="!isCollapsed" @open-change="emit('toggle')">
		<slot name="handle" />
		<CollapsibleTrigger class="trigger" :data-expands="path">
			<ChevronDown aria-hidden="true" />
			<span>{{ label }}</span>
			<span v-if="isCollapsed && summary != null" class="summary">{{ summary }}</span>
		</CollapsibleTrigger>
		<StatusBadge v-if="isCollapsed && hasErrors" intent="danger">
			<CircleAlert aria-hidden="true" />
			Has errors
		</StatusBadge>
		<slot name="actions" />
		<div v-if="isCollapsed && $slots.preview != null" class="preview"><slot name="preview" /></div>
		<CollapsiblePanel keep-mounted class="panel">
			<div v-if="wasExpanded" class="content" :data-field="path"><slot /></div>
		</CollapsiblePanel>
	</Collapsible>
</template>

<style scoped>
.item {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.25rem;
	padding: 0.5rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--bg);
}

/** The buttons go below the label in narrow columns. */
.trigger {
	flex: 1 1 9rem;
	gap: 0.5rem;
	min-inline-size: 0;
}

.trigger > * {
	flex-shrink: 0;
}

.trigger > svg {
	inline-size: 1rem;
	block-size: 1rem;
}

.trigger:not([data-open]) > svg {
	rotate: -90deg;
}

.trigger > .summary {
	flex-shrink: 1;
	overflow: hidden;
	color: var(--muted-fg);
	font-weight: 400;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.preview {
	flex-basis: 100%;
	min-inline-size: 0;
	padding: 0.25rem 0.5rem 0.5rem;
}

.panel {
	flex-basis: 100%;
	min-inline-size: 0;
	color: inherit;
}

.content {
	padding: 1rem 0.5rem 0.5rem;
}
</style>
