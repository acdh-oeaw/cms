<script setup lang="ts">
import { injectBlockForm, useBlockEditorComponents } from "../../block-form.ts";
import BlockEditorBoundary from "./block-editor-boundary.vue";
import BlockFields from "./block-fields.vue";

/** The form of a custom block, or section: the component of the app, if there is one, or all fields. */
const props = defineProps<{ name: string }>();

const form = injectBlockForm();
const components = useBlockEditorComponents(() => props.name);
</script>

<template>
	<!-- Created anew for each language, since e.g. rich text editors have state of their own. -->
	<BlockEditorBoundary
		v-if="components.form != null && !form.isTranslationMissing"
		:key="`form:${form.locale}`"
	>
		<component :is="components.form" />
		<template #fallback><BlockFields /></template>
	</BlockEditorBoundary>
	<BlockFields v-else :key="`fields:${form.locale}`" />
</template>
