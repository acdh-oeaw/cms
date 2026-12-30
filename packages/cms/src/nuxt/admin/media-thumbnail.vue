<script setup lang="ts">
import { type Option, getContentTypeLabel } from "../../editor/public.ts";
import { FileText } from "@lucide/vue";

defineProps<{ option: Option }>();
</script>

<template>
	<img v-if="option.thumbnailUrl != null" :src="option.thumbnailUrl" alt="" class="thumbnail" />
	<span v-else class="thumbnail">
		<FileText aria-hidden="true" />
		{{ getContentTypeLabel(option.contentType) }}
	</span>
</template>

<style scoped>
.thumbnail {
	display: flex;
	flex-shrink: 0;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 0.25rem;
	inline-size: 6rem;
	block-size: 6rem;
	border-radius: calc(var(--radius) * 0.8);
	background: var(--muted);
	color: var(--muted-fg);
	font-size: 0.75rem;
	object-fit: contain;
	text-transform: uppercase;
}

.thumbnail svg {
	inline-size: 1.25rem;
	block-size: 1.25rem;
}
</style>
