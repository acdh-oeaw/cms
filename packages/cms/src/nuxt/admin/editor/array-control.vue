<script setup lang="ts">
import { computed } from "vue";
import { getItemLabel } from "../../../admin/shared/messages.ts";
import {
	type Path,
	getSummary,
	hasCollapsibleItems,
	renewSectionIds,
} from "../../../editor/public.ts";
import type { ArrayField, Field, ObjectField } from "../../../schema/public.ts";
import { Plus } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";

import FieldControl from "./field-control.vue";
import FieldsControl from "./fields-control.vue";
import ItemList from "./item-list.vue";
import ItemIssues from "./item-issues.vue";
import { useEntryEditor } from "./use-entry-editor.ts";
import { useItemList } from "./use-item-list.ts";

const props = defineProps<{ field: ArrayField; path: Path }>();

const { state } = useEntryEditor();
const list = useItemList<unknown>(
	() => props.path,
	(item) => renewSectionIds(props.field.item, item),
);
const { items, keys, paths } = list;

const labels = computed(() =>
	keys.value.map((_, index) => getItemLabel(props.field.item.label, index)),
);
const itemFields = computed(() =>
	labels.value.map((label): Field => {
		return { ...props.field.item, label };
	}),
);

const isCollapsible = computed(() => hasCollapsibleItems(props.field));
const summaries = computed(() =>
	isCollapsible.value
		? items.value.map((item) =>
				getSummary(
					(props.field.item as ObjectField).fields,
					(item ?? {}) as Record<string, unknown>,
					state.value.referenceOptions,
				),
			)
		: undefined,
);
</script>

<template>
	<ItemList :list="list" :labels="labels" :summaries="summaries">
		<template #default="{ index }">
			<template v-if="isCollapsible">
				<p v-if="field.item.description != null" class="description">
					{{ field.item.description }}
				</p>
				<FieldsControl :fields="(field.item as ObjectField).fields" :path="paths[index]!" />
				<ItemIssues :path="paths[index]!" />
			</template>
			<FieldControl v-else :field="itemFields[index]!" :path="paths[index]!" />
		</template>
		<template #add>
			<Button @click="list.add(field.item.defaultValue())">
				<Plus aria-hidden="true" />
				Add {{ field.item.label.toLowerCase() }}
			</Button>
		</template>
	</ItemList>
</template>

<style scoped>
.description {
	margin-block-end: 1rem;
	color: var(--muted-fg);
	font-size: 0.875rem;
}
</style>
