<script setup lang="ts">
import { computed } from "vue";
import { getMissingSectionTranslationMessage } from "../../../admin/shared/messages.ts";
import { Plus } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";

import { config } from "virtual:acdh-cms/config";
import { injectBlockForm } from "../../block-form.ts";
import BlockField from "./block-field.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

/** All fields of a custom block, or section, the translated ones in the language which is edited. */
const { state } = useEntryEditor();
const form = injectBlockForm();

const missing = computed(() => {
	const { isTranslationMissing, locale } = form.value;

	return isTranslationMissing && locale != null
		? {
				label: config.locales[locale]!.label,
				isEntryTranslated: state.value.entryLocales.includes(locale),
			}
		: undefined;
});
/** Paths stay the same objects, see `fields-control.vue`. */
const paths = computed(() => {
	const { block, isTranslationMissing, locale } = form.value;

	return [
		...(locale != null && !isTranslationMissing ? Object.keys(block.translatedFields ?? {}) : []),
		...Object.keys(block.fields),
	].map((name) => [name]);
});
</script>

<template>
	<div class="fields">
		<div v-if="missing != null" class="missing">
			{{ getMissingSectionTranslationMessage(missing.label, missing.isEntryTranslated) }}
			<Button v-if="missing.isEntryTranslated" @click="() => form.addTranslation()">
				<Plus aria-hidden="true" />
				Add translation
			</Button>
		</div>
		<BlockField v-for="path in paths" :key="path[0]" :path="path" />
	</div>
</template>

<style scoped>
.fields {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
}

.missing {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	color: var(--muted-fg);
	font-size: 0.875rem;
}
</style>
