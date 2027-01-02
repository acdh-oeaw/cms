<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from "vue";
import { getFileCount } from "../../admin/shared/messages.ts";
import type { MediaLibraryProps } from "../../admin/pages-public.ts";
import { type Option, filterMedia } from "../../editor/public.ts";
import { X } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import { Input, InputClear, InputGroup } from "@ui-sdk/vue/input";

import EmptyState from "./empty-state.vue";
import MediaThumbnail from "./media-thumbnail.vue";
import MediaUpload from "./media-upload.vue";
import PageHeader from "./page-header.vue";
import { useEntryFilter } from "./use-entry-filter.ts";

const props = defineProps<MediaLibraryProps>();

/** Since the page was loaded. */
const uploaded = shallowRef<ReadonlyArray<Option>>([]);
const files = computed(() => [...uploaded.value, ...props.media]);

const { filter, setFilter, isMounted } = useEntryFilter();
const query = computed({
	get: () => filter.value.query,
	set: (value) => {
		setFilter({ query: value });
	},
});
const visible = computed(() => filterMedia(files.value, query.value));
const search = useTemplateRef<HTMLElement>("search");

function showAll(): void {
	setFilter({ query: "" });
	/** The button for this is gone then. */
	search.value?.querySelector("input")?.focus();
}

function onUploaded(option: Option): void {
	/** The search may not match the new file. */
	setFilter({ query: "" });
	uploaded.value = [option, ...uploaded.value];
}
</script>

<template>
	<PageHeader title="Media library" :description="getFileCount(files.length)" />
	<div class="library">
		<MediaUpload @uploaded="onUploaded" />
		<!-- Only works in the browser, so it is hidden until then. -->
		<div v-if="files.length > 0" class="filter" :class="{ pending: !isMounted }">
			<div ref="search" class="search">
				<InputGroup>
					<!-- Not of type "search", which has another button to clear it in some browsers. -->
					<Input
						v-model="query"
						role="searchbox"
						aria-label="Search files"
						placeholder="Search by label, or description…"
					/>
					<InputClear aria-label="Clear search"><X aria-hidden="true" /></InputClear>
				</InputGroup>
			</div>
			<p role="status">
				<template v-if="query.trim() !== ''">
					{{ visible.length }} of {{ getFileCount(files.length) }}
				</template>
			</p>
		</div>
		<EmptyState v-if="files.length === 0">No files uploaded yet.</EmptyState>
		<EmptyState v-else-if="visible.length === 0">
			No files match.
			<Button @click="showAll">Show all files</Button>
		</EmptyState>
		<ul v-else role="list">
			<li v-for="item in visible" :key="item.id">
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

.filter {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	margin-block-end: -1rem;
}

.filter.pending {
	visibility: hidden;
}

.search {
	inline-size: min(20rem, 100%);
}

.filter p {
	margin-inline-start: auto;
	color: var(--muted-fg);
	font-size: 0.875rem;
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
