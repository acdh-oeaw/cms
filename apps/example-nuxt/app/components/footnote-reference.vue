<script setup lang="ts">
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import {
	Popover,
	PopoverClose,
	PopoverContent,
	PopoverTitle,
	PopoverTrigger,
} from "@ui-sdk/vue/popover";

import RichText from "@acdh-oeaw/cms/nuxt/rich-text";

/** Shows the text of a footnote next to it. It is also at the end of the page, see `content-footnotes.vue`. */
defineProps<{ number: number; text: RichTextDocument }>();
</script>

<template>
	<Popover>
		<PopoverTrigger class="footnote" :aria-label="`Footnote ${number}`">{{
			number
		}}</PopoverTrigger>
		<PopoverContent :side-offset="4">
			<PopoverTitle>Footnote {{ number }}</PopoverTitle>
			<RichText :value="text" />
			<PopoverClose>Close</PopoverClose>
		</PopoverContent>
	</Popover>
</template>

<style scoped>
.footnote {
	min-block-size: auto;
	margin-inline: 0.125rem;
	padding: 0 0.375rem;
	font-size: 0.75em;
	vertical-align: super;
}
</style>
