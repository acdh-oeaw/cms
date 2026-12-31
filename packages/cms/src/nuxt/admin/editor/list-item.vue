<script setup lang="ts">
import { computed } from "vue";
import { type Path, getNestedIssues, toDotPath } from "../../../editor/public.ts";
import { GripVertical } from "@lucide/vue";

import CollapsibleItem from "./collapsible-item.vue";
import ItemActions from "./item-actions.vue";
import { SortableHandle, SortableItem } from "./sortable-list.ts";
import { useForm } from "./use-entry-editor.ts";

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

const { issues } = useForm();

const hasErrors = computed(() => getNestedIssues(issues.value, toDotPath(props.path)).length > 0);
</script>

<template>
	<SortableItem :value="itemKey" class="list-item">
		<CollapsibleItem
			v-if="isCollapsible"
			:label="label"
			:summary="summary"
			:is-collapsed="isCollapsed"
			:has-errors="hasErrors"
			:path="toDotPath(path)"
			@toggle="emit('toggle')"
		>
			<template #handle>
				<SortableHandle
					:value="itemKey"
					:aria-label="`Drag ${label}`"
					class="icon-button drag-handle"
				>
					<GripVertical aria-hidden="true" />
				</SortableHandle>
			</template>
			<template #actions>
				<ItemActions
					:item-key="itemKey"
					:label="label"
					@duplicate="emit('duplicate')"
					@remove="emit('remove')"
				/>
			</template>
			<template v-if="$slots.preview != null" #preview><slot name="preview" /></template>
			<slot />
		</CollapsibleItem>
		<div v-else class="row">
			<SortableHandle
				:value="itemKey"
				:aria-label="`Drag ${label}`"
				class="icon-button drag-handle"
			>
				<GripVertical aria-hidden="true" />
			</SortableHandle>
			<div class="content"><slot /></div>
			<ItemActions
				:item-key="itemKey"
				:label="label"
				@duplicate="emit('duplicate')"
				@remove="emit('remove')"
			/>
		</div>
	</SortableItem>
</template>

<style scoped>
.list-item {
	container-type: inline-size;
}

.list-item[data-moving] {
	opacity: 0.5;
}

/** The buttons are next to the input, rather than its label. */
.row {
	display: flex;
	flex-wrap: wrap;
	align-items: end;
	gap: 0.5rem;
}

.content {
	flex: 1;
	min-inline-size: 0;
}

/** The buttons go below the field, where they would leave it too little room. */
@container (width < 28rem) {
	.content {
		flex-basis: calc(100% - 2rem);
	}
}
</style>
