<script setup lang="ts">
import { BlockField, useBlockForm } from "@acdh-oeaw/cms/nuxt/block-editor";

import type { callout } from "../../shared/cms/config.ts";

const { value, setValue } = useBlockForm<typeof callout>();

const tones = [
	{ value: "info", label: "Information" },
	{ value: "warning", label: "Warning" },
];
</script>

<template>
	<!-- Both tones are shown, instead of a select. -->
	<fieldset class="tones">
		<legend>Tone</legend>
		<button
			v-for="tone in tones"
			:key="tone.value"
			type="button"
			:aria-pressed="value.tone === tone.value"
			@click="setValue(['tone'], tone.value)"
		>
			{{ tone.label }}
		</button>
	</fieldset>
	<BlockField :path="['text']" />
</template>

<style scoped>
.tones {
	display: flex;
	gap: 0.5rem;
	margin-block-end: 1.5rem;
	border: none;
	padding: 0;
}

.tones legend {
	margin-block-end: 0.5rem;
	font-weight: 500;
	font-size: 0.875rem;
}

.tones button {
	border: 1px solid var(--border);
	border-radius: var(--radius);
	padding: 0.25rem 0.75rem;
}

.tones button[aria-pressed="true"] {
	border-color: var(--primary);
	background-color: var(--primary-subtle);
}
</style>
