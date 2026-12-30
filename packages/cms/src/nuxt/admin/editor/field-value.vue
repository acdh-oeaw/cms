<script setup lang="ts">
import { computed } from "vue";
import { getValueText } from "../../../editor/public.ts";
import type {
	ArrayField,
	BlocksField,
	Field,
	ObjectField,
	RichTextDocument,
	RichTextField,
} from "../../../schema/public.ts";

import FieldValues from "./field-values.vue";
import RichTextValue from "./rich-text-value.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

/** Shows a value, without editing it. */
const props = defineProps<{ field: Field; value: unknown }>();

const { state } = useEntryEditor();

const items = computed(() => (Array.isArray(props.value) ? (props.value as Array<unknown>) : []));
const sections = computed(() =>
	(items.value as Array<{ type: string; data: unknown }>).map(({ type, data }) => {
		return { fields: (props.field as BlocksField).blocks[type]?.storedFields, data };
	}),
);
</script>

<template>
	<RichTextValue
		v-if="field.kind === 'richText'"
		:field="field as RichTextField"
		:value="value as RichTextDocument"
	/>
	<FieldValues
		v-else-if="field.kind === 'object'"
		:fields="(field as ObjectField).fields"
		:data="value"
	/>
	<ol v-else-if="field.kind === 'array'">
		<li v-for="(item, index) in items" :key="index">
			<FieldValue :field="(field as ArrayField).item" :value="item" />
		</li>
	</ol>
	<ol v-else-if="field.kind === 'blocks'">
		<li v-for="({ fields, data }, index) in sections" :key="index">
			<FieldValues v-if="fields != null" :fields="fields" :data="data" />
		</li>
	</ol>
	<span v-else class="text" v-text="getValueText(field, value, state.referenceOptions)" />
</template>

<style scoped>
ol {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	padding-inline-start: 1.25rem;
	list-style: decimal;
}

.text {
	overflow-wrap: break-word;
	white-space: pre-line;
}
</style>
