<script setup lang="ts">
import { computed } from "vue";
import { getFieldValues, getTextLanguage } from "../../../editor/public.ts";
import type { Fields } from "../../../schema/public.ts";

import { config } from "virtual:acdh-cms/config";
import FieldValue from "./field-value.vue";

/** The values of an object, a section, or a block in rich text. */
const props = defineProps<{ fields: Fields; data: unknown; isInline?: boolean }>();

const values = computed(() =>
	getFieldValues(props.fields, props.data).map((item) => {
		const { field, locale } = item;
		const options = locale != null ? config.locales[locale] : undefined;

		return {
			...item,
			label: locale != null ? (options?.label ?? locale) : field.label,
			language: options != null ? getTextLanguage(locale!, options) : undefined,
		};
	}),
);
</script>

<template>
	<span v-if="isInline" class="inline">
		<FieldValue
			v-for="{ name, field, value } in values"
			:key="name"
			:field="field"
			:value="value"
		/>
	</span>
	<dl v-else>
		<div v-for="{ name, field, value, label, language } in values" :key="name">
			<dt lang="en-GB">{{ label }}</dt>
			<dd v-bind="language"><FieldValue :field="field" :value="value" /></dd>
		</div>
	</dl>
</template>

<style scoped>
dl {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

dt {
	color: var(--muted-fg);
	font-size: 0.75rem;
}

.inline > :deep(* + *)::before {
	content: " · ";
}
</style>
