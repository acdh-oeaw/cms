<script setup lang="ts">
import { computed, inject } from "vue";
import { getSectionLabel, getUnknownSectionMessage } from "../../../admin/shared/messages.ts";
import {
	type Path,
	type Section,
	createSection,
	getSectionSummary,
	renewSectionIds,
} from "../../../editor/public.ts";
import type { Blocks, BlocksField } from "../../../schema/public.ts";
import { ChevronDown, Plus } from "@lucide/vue";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/vue/menu";

import ItemList from "./item-list.vue";
import { editorBlocksKey } from "../../block-form.ts";
import BlockEditorForm from "./block-editor-form.vue";
import BlockEditorPreview from "./block-editor-preview.vue";
import SectionForm from "./section-form.vue";
import { useEntryEditor } from "./use-entry-editor.ts";
import { useItemList } from "./use-item-list.ts";

const props = defineProps<{ field: BlocksField; path: Path }>();

const { state } = useEntryEditor();
const list = useItemList<Section>(
	() => props.path,
	(item) => (renewSectionIds(props.field, [item]) as Array<Section>)[0]!,
);
const { items, paths } = list;

const blocks = computed((): Blocks => props.field.blocks);
const labels = computed(() =>
	items.value.map(({ type }, index) => getSectionLabel(blocks.value, type, index)),
);
const editors = inject(editorBlocksKey, {});
const previews = computed(() =>
	items.value.map(
		({ type }) =>
			blocks.value[type] != null && Object.hasOwn(editors, type) && editors[type]!.preview != null,
	),
);
const summaries = computed(() =>
	items.value.map(({ type, data }, index) => {
		const block = blocks.value[type];

		return block != null && !previews.value[index]
			? getSectionSummary(block, data, state.value.referenceOptions, state.value.locale)
			: undefined;
	}),
);

function add(type: string): void {
	list.add(createSection(type, blocks.value[type]!, state.value.entryLocales));
}
</script>

<template>
	<ItemList :list="list" :labels="labels" :summaries="summaries" :previews="previews">
		<template #default="{ index }">
			<SectionForm
				v-if="blocks[items[index]!.type] != null"
				:block="blocks[items[index]!.type]!"
				:path="paths[index]!"
			>
				<BlockEditorForm :name="items[index]!.type" />
			</SectionForm>
			<p v-else class="error">{{ getUnknownSectionMessage(items[index]!.type) }}</p>
		</template>
		<template #preview="{ index }">
			<SectionForm :block="blocks[items[index]!.type]!" :path="paths[index]!">
				<BlockEditorPreview :name="items[index]!.type" />
			</SectionForm>
		</template>
		<template #add>
			<Menu @action="(type) => add(String(type))">
				<MenuTrigger>
					<Plus aria-hidden="true" />
					Add section
					<ChevronDown aria-hidden="true" />
				</MenuTrigger>
				<MenuContent align="start">
					<MenuItem v-for="(block, type) in blocks" :key="type" :value="type">
						{{ block.label }}
					</MenuItem>
				</MenuContent>
			</Menu>
		</template>
	</ItemList>
</template>

<style scoped>
.error {
	color: var(--danger-subtle-fg);
	font-size: 0.875rem;
}
</style>
