<script setup lang="ts">
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";

import ButtonLink from "./button-link.vue";
import ContentCallout from "./content-callout.vue";
import ContentFigure from "./content-figure.vue";
import FootnoteReference from "./footnote-reference.vue";
import RichText from "@acdh-oeaw/cms/nuxt/rich-text";

defineProps<{ value: RichTextDocument }>();

const blocks = {
	button: ButtonLink,
	callout: ContentCallout,
	figure: ContentFigure,
	footnote: FootnoteReference,
};
</script>

<template>
	<RichText :value="value" :blocks="blocks" />
</template>
