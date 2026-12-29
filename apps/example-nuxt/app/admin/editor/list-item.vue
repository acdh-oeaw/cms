<script setup lang="ts">
import { type Path, getNestedIssues, toDotPath } from "@acdh-oeaw/cms/editor";
import {
	ArrowDown,
	ArrowUp,
	ChevronDown,
	CircleAlert,
	Copy,
	GripVertical,
	Trash2,
} from "@lucide/vue";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/vue/collapsible";

import StatusBadge from "../status-badge.vue";
import { SortableDown, SortableHandle, SortableItem, SortableUp } from "./sortable-list.ts";
import { useEntryEditor } from "./use-entry-editor.ts";

/** An item of a list. One which can be collapsed has everything else about it in its header. */
const props = defineProps<{
	itemKey: string;
	label: string;
	path: Path;
	isCollapsible: boolean;
	isCollapsed: boolean;
	summary: string | undefined;
}>();
const emit = defineEmits<{ toggle: []; duplicate: []; remove: [] }>();

const { state } = useEntryEditor();

/** The errors in the content are hidden with it. */
const hasErrors = computed(
	() =>
		state.value.showIssues && getNestedIssues(state.value.issues, toDotPath(props.path)).length > 0,
);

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
	<SortableItem :value="itemKey" :class="isCollapsible ? 'section' : 'row'">
		<component
			:is="isCollapsible ? Collapsible : 'div'"
			v-bind="isCollapsible ? { open: !isCollapsed, onOpenChange: () => emit('toggle') } : {}"
			class="layout"
		>
			<SortableHandle :value="itemKey" :aria-label="`Drag ${label}`" class="button handle">
				<GripVertical aria-hidden="true" />
			</SortableHandle>
			<template v-if="isCollapsible">
				<CollapsibleTrigger class="trigger">
					<ChevronDown aria-hidden="true" />
					<span>{{ label }}</span>
					<span v-if="isCollapsed && summary != null" class="summary">{{ summary }}</span>
				</CollapsibleTrigger>
				<StatusBadge v-if="isCollapsed && hasErrors" intent="danger">
					<CircleAlert aria-hidden="true" />
					Has errors
				</StatusBadge>
			</template>
			<div v-else class="content"><slot /></div>
			<div class="actions">
				<SortableUp :value="itemKey" :aria-label="`Move ${label} up`" class="button">
					<ArrowUp aria-hidden="true" />
				</SortableUp>
				<SortableDown :value="itemKey" :aria-label="`Move ${label} down`" class="button">
					<ArrowDown aria-hidden="true" />
				</SortableDown>
				<button
					type="button"
					:aria-label="`Duplicate ${label}`"
					class="button"
					@click="emit('duplicate')"
				>
					<Copy aria-hidden="true" />
				</button>
				<button
					type="button"
					:aria-label="`Remove ${label}`"
					class="button"
					@click="emit('remove')"
				>
					<Trash2 aria-hidden="true" />
				</button>
			</div>
			<CollapsiblePanel v-if="isCollapsible" keep-mounted class="panel">
				<div v-if="wasExpanded" class="panel-content"><slot /></div>
			</CollapsiblePanel>
		</component>
	</SortableItem>
</template>

<style scoped>
.section {
	padding: 0.5rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--bg);
}

.layout {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.25rem;
}

/** Next to the input, rather than its label. */
.row .layout {
	align-items: end;
	gap: 0.5rem;
}

[data-moving] {
	opacity: 0.5;
}

.content {
	flex: 1;
	min-inline-size: 0;
}

.trigger {
	flex: 1;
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

.actions {
	display: flex;
	flex-shrink: 0;
	gap: 0.125rem;
}

.button {
	display: flex;
	align-items: center;
	justify-content: center;
	inline-size: 2rem;
	block-size: 2rem;
	border-radius: calc(var(--radius) * 0.8);
	color: var(--muted-fg);
}

.button:hover {
	background: var(--secondary);
	color: var(--fg);
}

.button:focus-visible {
	outline: 2px solid var(--ring);
	outline-offset: 2px;
}

.button[aria-disabled="true"] {
	background: none;
	opacity: 0.5;
}

.button svg {
	inline-size: 1rem;
	block-size: 1rem;
}

.handle {
	flex-shrink: 0;
	inline-size: 1.5rem;
	cursor: grab;
}

.panel {
	flex-basis: 100%;
	min-inline-size: 0;
	color: inherit;
}

.panel-content {
	padding: 1rem 0.5rem 0.5rem;
}

/** The buttons go below the field, where they would leave it too little room. */
@media (width < 40rem) {
	.row .content {
		flex-basis: calc(100% - 2rem);
	}

	.row .actions {
		margin-inline-start: auto;
	}
}
</style>
