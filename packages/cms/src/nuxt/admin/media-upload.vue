<script setup lang="ts">
import { getFileTypesMessage, getUploadMessage } from "../../admin/shared/messages.ts";
import {
	type Option,
	createMediaUploadsStore,
	fileTypes,
	imageTypes,
} from "../../editor/public.ts";
import { CircleAlert, CircleCheck, Upload } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/vue/file-input";

import { useStore } from "./editor/use-store.ts";

/** Uploads to the media library: files, or a single image. */
const props = defineProps<{ onlyImage?: boolean }>();
const emit = defineEmits<{ uploaded: [option: Option] }>();

const store = createMediaUploadsStore();
const state = useStore(store);

/** Accepted, and rejected files are reported one after another, but are uploaded together. */
let files: Array<File> = [];

function add(added: ReadonlyArray<File>): void {
	if (files.length === 0) {
		queueMicrotask(() => {
			void store.upload(props.onlyImage ? files.slice(0, 1) : files, {
				onlyImages: props.onlyImage,
				onUploaded(option) {
					emit("uploaded", option);
				},
			});
			files = [];
		});
	}

	files.push(...added);
}
</script>

<template>
	<div class="upload">
		<!-- Files are uploaded right away, so none stay in the input. Rejected ones get their message from the store. -->
		<FileInput
			:value="[]"
			:accept="[...(onlyImage ? imageTypes : fileTypes)]"
			:multiple="!onlyImage"
			:disabled="state.isUploading"
			@value-change="add"
			@reject="(rejected) => add(rejected.map(({ file }) => file))"
		>
			<FileInputDropzone>
				<Upload aria-hidden="true" />
				<p>Drop files here, or</p>
				<FileInputTrigger>{{ onlyImage ? "Choose a file" : "Choose files" }}</FileInputTrigger>
				<p class="hint">{{ getFileTypesMessage(onlyImage) }}</p>
			</FileInputDropzone>
		</FileInput>
		<ul aria-live="polite">
			<li v-for="(item, index) in state.uploads" :key="index" :data-status="item.status">
				<CircleCheck v-if="item.status === 'done'" aria-hidden="true" />
				<CircleAlert
					v-else-if="item.status === 'duplicate' || item.status === 'error'"
					aria-hidden="true"
				/>
				{{ getUploadMessage(item) }}
				<span v-if="item.status === 'duplicate'" class="actions">
					<Button
						v-if="onlyImage"
						:disabled="state.isUploading"
						@click="store.acceptExisting(index)"
						>Use existing</Button
					>
					<a v-else :href="`/admin/media/${item.existing.id}`">Show existing</a>
					<Button :disabled="state.isUploading" @click="store.uploadAnyway(index)"
						>Upload anyway</Button
					>
				</span>
			</li>
		</ul>
	</div>
</template>

<style scoped>
.upload {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	font-size: 0.875rem;
}

.hint {
	color: var(--muted-fg);
	font-size: 0.75rem;
}

.upload [data-slot="file-input"] {
	max-inline-size: none;
}

li {
	display: flex;
	align-items: center;
	gap: 0.5rem;
	overflow-wrap: anywhere;
}

.actions {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: 0.5rem;
	margin-inline-start: auto;
}

.actions a {
	text-decoration: underline;
}

li svg {
	flex-shrink: 0;
	inline-size: 1rem;
	block-size: 1rem;
}

[data-status="done"] svg {
	color: var(--success-subtle-fg);
}

[data-status="error"] {
	color: var(--danger-subtle-fg);
}
</style>
