<script setup lang="ts">
import { getFileTypesMessage, getUploadMessage } from "@acdh-oeaw/cms/admin/messages";
import { type Option, createMediaUploadsStore, imageTypes } from "@acdh-oeaw/cms/editor";
import { Upload } from "@lucide/vue";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/vue/file-input";

/** Uploads an image to the media library. */
const emit = defineEmits<{ uploaded: [option: Option] }>();

const store = createMediaUploadsStore();
const state = shallowRef(store.getState());
onScopeDispose(
	store.subscribe(() => {
		state.value = store.getState();
	}),
);

function upload(files: ReadonlyArray<File>): void {
	void store.upload(files.slice(0, 1), {
		onlyImages: true,
		onUploaded(option) {
			emit("uploaded", option);
		},
	});
}
</script>

<template>
	<div class="upload">
		<!-- Files are uploaded right away, so none stay in the input. Rejected ones get their message from the store. -->
		<FileInput
			:value="[]"
			:accept="[...imageTypes]"
			:disabled="state.isUploading"
			@value-change="upload"
			@reject="(rejected) => upload(rejected.map(({ file }) => file))"
		>
			<FileInputDropzone>
				<Upload aria-hidden="true" />
				<p>Drop files here, or</p>
				<FileInputTrigger>Choose a file</FileInputTrigger>
				<p class="hint">{{ getFileTypesMessage(true) }}</p>
			</FileInputDropzone>
		</FileInput>
		<ul aria-live="polite">
			<li v-for="(item, index) in state.uploads" :key="index" :data-status="item.status">
				{{ getUploadMessage(item) }}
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

[data-status="error"] {
	color: var(--danger-subtle-fg);
}
</style>
