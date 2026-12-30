<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { getFileCount } from "../../admin/shared/messages.ts";
import type { MediaLibraryProps } from "../../admin/pages-public.ts";
import type { Option } from "../../editor/public.ts";

import EmptyState from "./empty-state.vue";
import MediaThumbnail from "./media-thumbnail.vue";
import MediaUpload from "./media-upload.vue";
import PageHeader from "./page-header.vue";

const props = defineProps<MediaLibraryProps>();

/** Since the page was loaded. */
const uploaded = shallowRef<ReadonlyArray<Option>>([]);
const files = computed(() => [...uploaded.value, ...props.media]);

function onUploaded(option: Option): void {
	uploaded.value = [option, ...uploaded.value];
}
</script>

<template>
	<PageHeader title="Media library" :description="getFileCount(files.length)" />
	<div class="library">
		<MediaUpload @uploaded="onUploaded" />
		<EmptyState v-if="files.length === 0">No files uploaded yet.</EmptyState>
		<ul v-else role="list">
			<li v-for="item in files" :key="item.id">
				<a :href="`/admin/media/${item.id}`">
					<MediaThumbnail :option="item" class="thumbnail" />
					<span class="label">{{ item.label }}</span>
				</a>
			</li>
		</ul>
	</div>
</template>

<style scoped>
.library {
	display: flex;
	flex-direction: column;
	gap: 2rem;
}

ul {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
	gap: 1rem;
}

a {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	padding: 0.5rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--card);
	font-size: 0.75rem;
	font-weight: 500;
}

a:hover {
	border-color: var(--input);
	background: var(--muted);
}

a:focus-visible {
	outline: 2px solid var(--ring);
	outline-offset: 2px;
}

.thumbnail.thumbnail {
	inline-size: 100%;
	block-size: auto;
	aspect-ratio: 1;
}

.label {
	overflow: hidden;
	padding-inline: 0.25rem;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
