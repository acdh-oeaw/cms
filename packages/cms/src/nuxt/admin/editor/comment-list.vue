<script setup lang="ts">
import type { CommentField, CommentSummary } from "../../../editor/public.ts";

import CommentItem from "./comment-item.vue";

defineProps<{
	label: string;
	comments: ReadonlyArray<CommentSummary>;
	/** What comments can be about. */
	fields: ReadonlyArray<CommentField>;
	isBusy: boolean;
}>();
const emit = defineEmits<{
	change: [action: "remove" | "reopen" | "resolve", id: string];
	cancel: [];
}>();
</script>

<template>
	<ul v-if="comments.length > 0" :aria-label="label">
		<CommentItem
			v-for="comment in comments"
			:key="comment.id"
			:comment="comment"
			:field="fields.find(({ path }) => path === comment.field)"
			:is-busy="isBusy"
			@resolve="emit('change', 'resolve', comment.id)"
			@reopen="emit('change', 'reopen', comment.id)"
			@remove="emit('change', 'remove', comment.id)"
			@cancel="emit('cancel')"
		/>
	</ul>
</template>

<style scoped>
ul {
	display: flex;
	flex-direction: column;
	gap: 0.75rem;
}
</style>
