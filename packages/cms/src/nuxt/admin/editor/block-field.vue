<script setup lang="ts">
import { computed, inject, provide } from "vue";
import {
	type Path,
	getBlockField,
	getTextLanguage,
	isTranslatedField,
	toDotPath,
} from "../../../editor/public.ts";

import { config } from "virtual:acdh-cms/config";
import { injectBlockForm } from "../../block-form.ts";
import FieldControl from "./field-control.vue";
import TranslatedField from "./translated-field.vue";
import { textLanguageKey } from "./use-entry-editor.ts";

/** One field of a custom block, or section. */
const props = defineProps<{ path: Path }>();

const form = injectBlockForm();

const field = computed(() => {
	const { block, value } = form.value;
	const field = getBlockField(block, value, props.path);

	if (field == null) {
		throw new Error(`The block "${block.label}" has no field "${toDotPath(props.path)}".`);
	}

	return field;
});
const isTranslated = computed(() => isTranslatedField(form.value.block, props.path));

const parentLanguage = inject(textLanguageKey, undefined);
provide(
	textLanguageKey,
	computed(() => {
		const { locale } = form.value;

		return isTranslated.value && locale != null
			? getTextLanguage(locale, config.locales[locale]!)
			: parentLanguage?.value;
	}),
);

/** Stays the same object, so that the field does not render again on every keystroke. */
const dotPath = computed(() => JSON.stringify(form.value.getFieldPath(props.path)));
const fieldPath = computed(() => JSON.parse(dotPath.value) as Path);
</script>

<template>
	<component
		:is="isTranslated && path.length === 1 ? TranslatedField : FieldControl"
		:field="field"
		:path="fieldPath"
	/>
</template>
