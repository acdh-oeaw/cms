<script setup lang="ts">
import { getMissingSectionTranslationMessage } from "@acdh-oeaw/cms/admin/messages";
import { type Path, createDefaultValue, getTextLanguage } from "@acdh-oeaw/cms/editor";
import type { Block, TranslatedBlock } from "@acdh-oeaw/cms/schema";
import { Plus } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";

import { config } from "../../../shared/cms/config.ts";
import FieldsControl from "./fields-control.vue";
import { useEntryEditor, useForm } from "./use-entry-editor.ts";

/** The fields of a section, the translated ones in the language which is edited. */
const props = defineProps<{ block: Block | TranslatedBlock; path: Path }>();

const { state } = useEntryEditor();
const { getValue, setValue } = useForm();

const dataPath = computed(() => [...props.path, "data"]);
const translation = computed(() => {
	const { locale } = state.value;
	const { translatedFields } = props.block;

	if (locale == null || translatedFields == null) {
		return undefined;
	}

	const options = config.locales[locale as keyof typeof config.locales];

	return {
		locale,
		label: options.label,
		language: getTextLanguage(locale, options),
		fields: translatedFields,
		path: [...dataPath.value, "translations", locale],
	};
});
const isTranslated = computed(
	() => translation.value != null && getValue(translation.value.path) != null,
);
const isEntryTranslated = computed(
	() => translation.value != null && state.value.entryLocales.includes(translation.value.locale),
);

function addTranslation(): void {
	const { path, fields } = translation.value!;
	setValue(path, createDefaultValue(fields));
}
</script>

<template>
	<div class="section">
		<template v-if="translation != null">
			<FieldsControl
				v-if="isTranslated"
				:key="translation.locale"
				:fields="translation.fields"
				:path="translation.path"
				:language="translation.language"
			/>
			<div v-else class="missing">
				{{ getMissingSectionTranslationMessage(translation.label, isEntryTranslated) }}
				<Button v-if="isEntryTranslated" @click="addTranslation">
					<Plus aria-hidden="true" />
					Add translation
				</Button>
			</div>
		</template>
		<FieldsControl
			v-if="Object.keys(block.fields).length > 0"
			:fields="block.fields"
			:path="dataPath"
		/>
	</div>
</template>

<style scoped>
.section {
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
