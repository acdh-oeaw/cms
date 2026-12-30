<script setup lang="ts">
import { computed, shallowRef, useId } from "vue";
import { getNoImageMessage } from "../../../admin/shared/messages.ts";
import { type Option, filterImages } from "../../../editor/public.ts";
import type { ImageField } from "../../../schema/public.ts";
import { Image } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/vue/dialog";
import { Input } from "@ui-sdk/vue/input";
import { Listbox, ListboxItem } from "@ui-sdk/vue/listbox";

import MediaThumbnail from "../media-thumbnail.vue";
import MediaUpload from "../media-upload.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

/** Chooses an image from the media library, or uploads one. */
const props = defineProps<{ field: ImageField; value: string; error: string }>();
const emit = defineEmits<{ change: [id: string] }>();

const { state } = useEntryEditor();
const id = useId();

/** Not in the form of the entry, which it would submit. */
const container = document.body;
const isOpen = shallowRef(false);
const query = shallowRef("");
/** While the editor is open, so not part of the options loaded with the page. */
const uploaded = shallowRef<ReadonlyArray<Option>>([]);

const options = computed(() => [
	...uploaded.value,
	...(state.value.referenceOptions[props.field.collection] ?? []),
]);
const selected = computed(() => options.value.find((option) => option.id === props.value));
const images = computed(() => filterImages(options.value, query.value));

function select(id: string | null): void {
	if (id != null) {
		emit("change", id);
		isOpen.value = false;
	}
}

function onUploaded(option: Option): void {
	uploaded.value = [option, ...uploaded.value];
	select(option.id);
}
</script>

<template>
	<div
		role="group"
		class="image"
		:aria-labelledby="`${id}-label`"
		:aria-describedby="field.description != null ? `${id}-description` : undefined"
	>
		<span :id="`${id}-label`" class="label">
			{{ field.label }}
			<span v-if="field.optional === true" class="muted">(optional)</span>
		</span>
		<p v-if="field.description != null" :id="`${id}-description`" class="muted">
			{{ field.description }}
		</p>
		<div class="box" :data-invalid="error !== ''">
			<MediaThumbnail v-if="selected != null" :option="selected" class="preview" />
			<span v-else class="preview placeholder"><Image aria-hidden="true" /></span>
			<span class="title" :class="{ muted: selected == null }">
				{{ selected?.label ?? getNoImageMessage(value) }}
			</span>
			<Dialog v-model:open="isOpen">
				<DialogTrigger>{{ selected != null ? "Change" : "Choose" }}</DialogTrigger>
				<DialogBackdrop :container="container" />
				<DialogContent :container="container" class="media-picker">
					<DialogTitle>Choose {{ field.label.toLowerCase() }}</DialogTitle>
					<MediaUpload only-image @uploaded="onUploaded" />
					<Input
						type="search"
						aria-label="Search the media library"
						placeholder="Search the media library…"
						:value="query"
						@value-change="(text) => (query = text)"
					/>
					<Listbox
						v-if="images.length > 0"
						aria-label="Media library"
						orientation="horizontal"
						class="images"
						:value="value !== '' ? value : null"
						@value-change="select"
					>
						<ListboxItem
							v-for="option in images"
							:key="option.id"
							:value="option.id"
							class="option"
						>
							<MediaThumbnail :option="option" />
							<span>{{ option.label }}</span>
						</ListboxItem>
					</Listbox>
					<p v-else class="muted">No images found.</p>
					<div class="popover-actions"><DialogClose>Close</DialogClose></div>
				</DialogContent>
			</Dialog>
			<Button v-if="field.optional === true && value !== ''" @click="emit('change', '')">
				Remove
			</Button>
		</div>
		<p v-if="error !== ''" class="error">{{ error }}</p>
	</div>
</template>

<style scoped>
.image {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	font-size: 0.875rem;
}

.label {
	font-weight: 500;
}

.muted {
	color: var(--muted-fg);
	font-weight: 400;
}

.error {
	color: var(--danger-subtle-fg);
}

.box {
	display: flex;
	align-items: center;
	gap: 0.75rem;
	padding: 0.5rem;
	border: 1px solid var(--input);
	border-radius: var(--radius);
}

.box[data-invalid="true"] {
	border-color: var(--danger-subtle-fg);
}

.preview {
	flex-shrink: 0;
	inline-size: 4rem;
	block-size: 4rem;
}

.placeholder {
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: calc(var(--radius) * 0.8);
	background: var(--muted);
	color: var(--muted-fg);
}

.title {
	flex: 1;
	overflow: hidden;
	min-inline-size: 0;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.images {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
	gap: 0.75rem;
	overflow: auto;
	max-block-size: 24rem;
	padding: 0.25rem;
	border: 0;
}

.option {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 0.5rem;
	block-size: auto;
	padding: 0.5rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	font-size: 0.75rem;
}

.option[aria-selected="true"] {
	border-color: var(--primary);
	outline: 1px solid var(--primary);
}

.option span {
	overflow: hidden;
	max-inline-size: 100%;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
