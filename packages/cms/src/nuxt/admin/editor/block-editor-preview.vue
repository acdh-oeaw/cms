<script setup lang="ts">
import { computed, inject } from "vue";
import { getTextLanguage } from "../../../editor/public.ts";

import { config } from "virtual:acdh-cms/config";
import { injectBlockForm, useBlockEditorComponents } from "../../block-form.ts";
import BlockEditorBoundary from "./block-editor-boundary.vue";
import { textLanguageKey } from "./use-entry-editor.ts";

/** The preview of the app for a custom block, or section, or the content of the slot. */
const props = defineProps<{ name: string }>();

const form = injectBlockForm();
const components = useBlockEditorComponents(() => props.name);

const textLanguage = inject(textLanguageKey, undefined);
const language = computed(() => {
	const { locale } = form.value;

	return locale != null ? getTextLanguage(locale, config.locales[locale]!) : textLanguage?.value;
});
</script>

<template>
	<BlockEditorBoundary
		v-if="components.preview != null && !form.isTranslationMissing"
		:reset-key="form.value"
	>
		<span v-bind="language" class="preview"><component :is="components.preview" /></span>
		<template #fallback><slot /></template>
	</BlockEditorBoundary>
	<slot v-else />
</template>

<style scoped>
.preview {
	display: contents;
}
</style>
