<script setup lang="ts">
import type { MediaDetailsProps } from "../../admin/pages-public.ts";
import { getContentTypeLabel } from "../../editor/public.ts";
import { ExternalLink } from "@lucide/vue";

import ButtonLink from "./button-link.vue";
import UsageList from "./usage-list.vue";

/** The file, above the editor for its texts. */
defineProps<MediaDetailsProps>();
</script>

<template>
	<div class="details">
		<img
			v-if="imageUrl != null"
			:src="imageUrl"
			alt=""
			:width="width"
			:height="height"
			class="preview"
			:data-sized="width != null && height != null"
		/>
		<span v-else class="preview">{{ getContentTypeLabel(contentType) }}</span>
		<div class="text">
			<ButtonLink :href="fileUrl" target="_blank">
				<ExternalLink aria-hidden="true" />
				Open original file
			</ButtonLink>
			<section aria-labelledby="usages-heading">
				<h2 id="usages-heading">Used in</h2>
				<p v-if="usages.length === 0">Not used anywhere yet - it can be deleted.</p>
				<UsageList v-else :usages="usages" />
			</section>
		</div>
	</div>
</template>

<style scoped>
.details {
	display: flex;
	flex-wrap: wrap;
	gap: 1.5rem;
	margin-block-end: 2rem;
	padding: 1.5rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--card);
}

.preview {
	display: flex;
	align-items: center;
	justify-content: center;
	inline-size: min(20rem, 100%);
	block-size: 10rem;
	border-radius: calc(var(--radius) * 0.8);
	background: var(--muted);
	color: var(--muted-fg);
	object-fit: contain;
	text-transform: uppercase;
}

img.preview {
	block-size: 20rem;
}

/** Reserves the space it needs while it loads. */
img.preview[data-sized="true"] {
	block-size: auto;
	max-block-size: 20rem;
}

.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: start;
	gap: 1rem;
	min-inline-size: min(12rem, 100%);
}

section {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

h2 {
	font-size: 0.875rem;
	font-weight: 600;
}

p {
	color: var(--muted-fg);
	font-size: 0.875rem;
}
</style>
