<script setup lang="ts">
import { computed } from "vue";
import { type LayoutFields, getTextLanguage } from "../../../editor/public.ts";
import { hasTranslations } from "../../../schema/public.ts";

import { config } from "virtual:acdh-cms/config";
import EntryId from "./entry-id.vue";
import FieldsCard from "./fields-card.vue";
import FieldsControl from "./fields-control.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

/** Fields of the entry in the main area, or at the side. */
defineProps<{
	fields: LayoutFields;
	/** The field the id of a new entry is derived from, and shown after. */
	idSource?: string;
}>();

const { state } = useEntryEditor();

/** Without translations, there is no locale. */
const translatedLocale = computed(() =>
	state.value.descriptor.translatedFields != null ? state.value.locale : undefined,
);
const isMissing = computed(
	() =>
		translatedLocale.value != null && !state.value.entryLocales.includes(translatedLocale.value),
);
const ownPath = computed(() =>
	translatedLocale.value != null ? ["translations", translatedLocale.value] : [],
);
const language = computed(() =>
	translatedLocale.value != null
		? getTextLanguage(translatedLocale.value, config.locales[translatedLocale.value]!)
		: undefined,
);
</script>

<template>
	<!-- The fields are created anew with other data, since some keep what is being entered. -->
	<FieldsCard v-if="!isMissing && Object.keys(fields.own).length > 0">
		<FieldsControl
			:key="`${state.locale}:${state.version}`"
			:fields="fields.own"
			:path="ownPath"
			:language="language"
		>
			<template #after="{ field }"><EntryId v-if="field === idSource" /></template>
		</FieldsControl>
	</FieldsCard>
	<FieldsCard v-if="Object.keys(fields.shared).length > 0">
		<div>
			<h2>Shared content</h2>
			<p>
				{{
					hasTranslations(fields.shared)
						? "The same in all languages, except for fields which show a language."
						: "The same in all languages."
				}}
			</p>
		</div>
		<FieldsControl :key="state.version" :fields="fields.shared" :path="[]">
			<template #after="{ field }"><EntryId v-if="field === idSource" /></template>
		</FieldsControl>
	</FieldsCard>
</template>

<style scoped>
h2 {
	font-size: 1.125rem;
	font-weight: 600;
}

p {
	color: var(--muted-fg);
	font-size: 0.875rem;
}
</style>
