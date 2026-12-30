<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import {
	formatDateTime,
	getCommentFieldLabel,
	getResolvedMessage,
} from "../../../admin/shared/messages.ts";
import type { CommentField, CommentSummary } from "../../../editor/public.ts";
import { Button } from "@ui-sdk/vue/button";

import { config } from "virtual:acdh-cms/config";
import StatusBadge from "../status-badge.vue";

const props = defineProps<{
	comment: CommentSummary;
	/** What the comment is about, if it still exists. */
	field: CommentField | undefined;
	isBusy: boolean;
}>();
const emit = defineEmits<{
	resolve: [];
	reopen: [];
	remove: [];
	/** The focused button goes away. */
	cancel: [];
}>();

const localeLabel = computed(() => {
	const locale = props.field?.locale;

	return locale != null ? (config.locales[locale]?.label ?? locale) : undefined;
});

const isRemoving = shallowRef(false);
const confirmation = useTemplateRef("confirmation");
watch(
	isRemoving,
	() => {
		confirmation.value?.querySelector("button")?.focus();
	},
	{ flush: "post" },
);

function cancel(): void {
	isRemoving.value = false;
	emit("cancel");
}
</script>

<template>
	<li>
		<div class="author">
			<span>{{ comment.author }}</span>
			<time :datetime="comment.at" class="muted">{{ formatDateTime(comment.at) }}</time>
		</div>
		<div v-if="comment.field != null" class="field muted">
			{{ getCommentFieldLabel(field) }}
			<StatusBadge v-if="localeLabel != null">{{ localeLabel }}</StatusBadge>
		</div>
		<p class="text" v-text="comment.text" />
		<p v-if="comment.resolvedAt != null" class="muted">{{ getResolvedMessage(comment) }}</p>
		<div v-if="isRemoving" ref="confirmation" class="actions">
			Delete this comment?
			<Button @click="cancel">Cancel</Button>
			<Button data-variant="destructive" :disabled="isBusy" @click="emit('remove')">Delete</Button>
		</div>
		<div v-else class="actions">
			<Button v-if="comment.resolvedAt != null" :disabled="isBusy" @click="emit('reopen')">
				Reopen
			</Button>
			<Button v-else :disabled="isBusy" @click="emit('resolve')">Resolve</Button>
			<Button v-if="comment.canRemove" :disabled="isBusy" @click="isRemoving = true">
				Delete
			</Button>
		</div>
	</li>
</template>

<style scoped>
li {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	padding: 0.75rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
}

.author {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: space-between;
	gap: 0 0.75rem;
	font-weight: 500;
}

.muted {
	color: var(--muted-fg);
	font-size: 0.75rem;
	font-weight: 400;
}

.field,
.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
}

.text {
	overflow-wrap: break-word;
	white-space: pre-wrap;
}
</style>
