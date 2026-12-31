<script setup lang="ts">
import { useBlockForm } from "@acdh-oeaw/cms/nuxt/block-editor";

import type { button } from "../../shared/cms/config.ts";

/** Shows buttons in the text like on the site. */
const { value } = useBlockForm<typeof button>();
</script>

<template>
	<span class="button">{{ value.label || "Button" }}</span>
</template>

<style scoped>
.button {
	display: inline-block;
	border-radius: var(--radius);
	background-color: var(--primary);
	padding: 0.125rem 0.75rem;
	color: var(--primary-fg);
}
</style>
