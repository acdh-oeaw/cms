<script setup lang="ts">
import type { NumberedBlock } from "@acdh-oeaw/cms/schema";

import type { footnote } from "../../shared/cms/config.ts";
import RichText from "@acdh-oeaw/cms/nuxt/rich-text";

/** The notes at the end of a page, e.g. for print, and without javascript. */
defineProps<{ footnotes: Array<NumberedBlock<{ footnote: typeof footnote }>> }>();
</script>

<template>
	<section v-if="footnotes.length > 0" aria-label="Footnotes">
		<ol>
			<li v-for="footnote of footnotes" :key="footnote.number">
				<RichText :value="footnote.text" />
			</li>
		</ol>
	</section>
</template>
