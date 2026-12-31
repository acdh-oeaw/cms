<script setup lang="ts" generic="T">
import { SortableList } from "./sortable-list.ts";
import ListItem from "./list-item.vue";
import type { ItemList } from "./use-item-list.ts";

/** The items of an array, or blocks field, which can be moved, duplicated, and removed. */
const props = defineProps<{
	list: ItemList<T>;
	labels: ReadonlyArray<string>;
	/** Shown instead of the content of collapsed items. Without, items cannot be collapsed. */
	summaries?: ReadonlyArray<string | undefined>;
	/** Which items have a preview. */
	previews?: ReadonlyArray<boolean>;
}>();

defineSlots<{
	/** The content of an item. */
	default: (props: { index: number }) => unknown;
	/** Shown below the header of a collapsed item. */
	preview?: (props: { index: number }) => unknown;
	/** What to add. */
	add: () => unknown;
}>();

/** Reactive only at the top level of props. */
const { items, keys, paths, collapsed, isAllCollapsed } = props.list;
</script>

<template>
	<SortableList
		v-if="items.length > 0"
		v-slot="{ state }"
		class="items"
		:value="[...keys]"
		:labels="labels"
		@value-change="list.reorder"
	>
		<template v-for="key in state.order" :key="key">
			<ListItem
				v-if="keys.includes(key)"
				:item-key="key"
				:label="labels[keys.indexOf(key)]!"
				:path="paths[keys.indexOf(key)]!"
				:is-collapsible="summaries != null"
				:is-collapsed="collapsed.has(key)"
				:summary="summaries?.[keys.indexOf(key)]"
				@toggle="list.toggle(key)"
				@duplicate="list.duplicate(keys.indexOf(key))"
				@remove="list.remove(keys.indexOf(key))"
			>
				<template v-if="previews?.[keys.indexOf(key)] === true" #preview>
					<slot name="preview" :index="keys.indexOf(key)" />
				</template>
				<slot :index="keys.indexOf(key)" />
			</ListItem>
		</template>
	</SortableList>
	<div class="footer">
		<slot name="add" />
		<button
			v-if="summaries != null && items.length > 1"
			type="button"
			class="toggle-all"
			@click="list.toggleAll"
		>
			{{ isAllCollapsed ? "Expand all" : "Collapse all" }}
		</button>
	</div>
</template>

<style scoped>
.items {
	display: flex;
	flex-direction: column;
	gap: 0.75rem;
	margin: 0;
	padding: 0;
	list-style: none;
}

.footer {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.5rem;
}

.toggle-all {
	padding: 0.25rem 0.625rem;
	border-radius: calc(var(--radius) * 0.8);
	font-size: 0.875rem;
	font-weight: 500;
}

.toggle-all:hover {
	background: var(--secondary);
}
</style>
