<script setup lang="ts">
import { removeLinks } from "@acdh-oeaw/cms/editor";
import type { RichTextDocument, RichTextField } from "@acdh-oeaw/cms/schema";
import { type FunctionalComponent, h } from "vue";

import RichText from "../../components/rich-text.ts";
import FieldValues from "./field-values.vue";

/** Blocks show the values of their fields. */
const props = defineProps<{ field: RichTextField; value: RichTextDocument }>();

const { blocks, inlineBlocks } = props.field;

function createBlock(
	{ fields }: RichTextField["blocks"][string],
	isInline: boolean,
): FunctionalComponent<Record<string, unknown>> {
	const Block: FunctionalComponent<Record<string, unknown>> = (data) =>
		h(isInline ? "span" : "div", { class: "not-prose block" }, [
			h(FieldValues, { fields, data, isInline }),
		]);
	/** Otherwise, some attributes would also be set on the element. */
	Block.inheritAttrs = false;

	return Block;
}

const components = {
	...Object.fromEntries(
		Object.entries(blocks).map(([type, block]) => [type, createBlock(block, false)]),
	),
	...Object.fromEntries(
		Object.entries(inlineBlocks).map(([type, block]) => [type, createBlock(block, true)]),
	),
};
</script>

<template>
	<div class="cms:prose cms:max-w-none value">
		<RichText :value="removeLinks(value.content)" :blocks="components" />
	</div>
</template>

<style scoped>
.value {
	color: inherit;
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.value :deep(div.block) {
	margin-block: 1rem;
	padding: 0.75rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
}

.value :deep(span.block) {
	padding-inline: 0.25rem;
	border: 1px solid var(--border);
	border-radius: calc(var(--radius) * 0.6);
}

/** The text of e.g. a footnote stays in the line. */
.value :deep(span.block :is(.value, p)) {
	display: inline;
}
</style>
