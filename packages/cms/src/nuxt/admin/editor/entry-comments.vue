<script setup lang="ts">
import { getCommentFieldLabel, getErrorMessage } from "../../../admin/shared/messages.ts";
import {
	type EditorTarget,
	createCommentsStore,
	getCommentFields,
	maxCommentLength,
} from "../../../editor/public.ts";
import { ChevronDown, MessageSquare } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/vue/dialog";
import { Field, FieldLabel } from "@ui-sdk/vue/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/vue/select";
import { Textarea } from "@ui-sdk/vue/textarea";
import { type ComponentPublicInstance, computed, nextTick, shallowRef, useTemplateRef } from "vue";

import StatusBadge from "../status-badge.vue";
import CommentList from "./comment-list.vue";
import { useEntryEditor } from "./use-entry-editor.ts";
import { useStore } from "./use-store.ts";

/** A button which shows how many comments are open, and opens a dialog with all of them. */
const props = defineProps<{ target: EditorTarget }>();

const { state } = useEntryEditor();
const store = createCommentsStore(props.target);
const commentsState = useStore(store);
void store.load();

/** Not in the form of the entry, which it would submit. */
const container = document.body;
/** The option for the whole entry, which cannot clash with a path. */
const entryOption = "\u0000entry";

const comments = computed(() => commentsState.value.comments ?? []);
const open = computed(() => comments.value.filter((comment) => comment.resolvedAt == null));
const resolved = computed(() => comments.value.filter((comment) => comment.resolvedAt != null));
const showResolved = shallowRef(false);

/** Kept when the dialog is closed, e.g. to look something up. */
const text = shallowRef("");
const selectedPath = shallowRef(entryOption);

/** Only computed while the dialog is shown, since the data changes on every keystroke. */
const fields = computed(() => getCommentFields(state.value.descriptor, state.value.data));
/** New comments can be about the language which is edited. */
const options = computed(() => [
	{ value: entryOption, label: "The whole entry" },
	...fields.value
		.filter(({ locale }) => locale == null || locale === state.value.locale)
		.map((field) => {
			return { value: field.path, label: getCommentFieldLabel(field) };
		}),
]);
/** Not one of another language, or a section which was removed since. */
const path = computed(() =>
	options.value.some(({ value }) => value === selectedPath.value)
		? selectedPath.value
		: entryOption,
);

/** Buttons go away with what they change, and with them the focus. */
const body = useTemplateRef("body");
const input = useTemplateRef<ComponentPublicInstance<unknown, unknown>>("input");

function focusBody(): void {
	body.value?.focus({ preventScroll: true });
}

async function change(action: "remove" | "reopen" | "resolve", id: string): Promise<void> {
	await store[action](id);
	focusBody();
}

async function add(): Promise<void> {
	const field = path.value !== entryOption ? path.value : undefined;

	if (await store.add({ text: text.value, field })) {
		text.value = "";
		/** Below the new comment, so that it is scrolled to where it ends up. */
		await nextTick();
		(input.value?.$el as HTMLElement | undefined)?.focus();
	}
}
</script>

<template>
	<Dialog @open-change="(isOpen) => isOpen && store.load()">
		<DialogTrigger>
			<MessageSquare aria-hidden="true" />
			Comments
			<StatusBadge v-if="open.length > 0">
				{{ open.length }} <span class="cms:sr-only">open</span>
			</StatusBadge>
		</DialogTrigger>
		<DialogBackdrop :container="container" />
		<DialogContent :container="container" class="comments-dialog">
			<DialogTitle>Comments</DialogTitle>
			<DialogDescription>
				For everyone who can edit. They stay when the entry is published, but are not shown on the
				website.
			</DialogDescription>
			<div ref="body" tabindex="-1" class="dialog-body">
				<p v-if="commentsState.error != null" role="alert" class="note" data-intent="danger">
					{{ getErrorMessage(commentsState.error) }}
				</p>
				<p v-else-if="open.length === 0" class="muted">No open comments.</p>
				<CommentList
					label="Open comments"
					:comments="open"
					:fields="fields"
					:is-busy="commentsState.isBusy"
					@change="change"
					@cancel="focusBody"
				/>
				<Field>
					<FieldLabel>About</FieldLabel>
					<Select
						:items="options"
						:value="path"
						@value-change="(value) => (selectedPath = value as string)"
					>
						<SelectTrigger><SelectValue /><ChevronDown aria-hidden="true" /></SelectTrigger>
						<SelectContent>
							<SelectItem v-for="option in options" :key="option.value" :value="option.value">
								{{ option.label }}
							</SelectItem>
						</SelectContent>
					</Select>
				</Field>
				<Field>
					<FieldLabel>New comment</FieldLabel>
					<Textarea ref="input" v-model:value="text" :maxlength="maxCommentLength" />
				</Field>
				<Button
					data-variant="solid"
					class="start"
					:disabled="commentsState.isBusy || text.trim() === ''"
					@click="add"
				>
					Add comment
				</Button>
				<Button
					v-if="resolved.length > 0"
					class="start"
					:aria-expanded="showResolved"
					@click="showResolved = !showResolved"
				>
					{{ showResolved ? "Hide" : "Show" }} resolved ({{ resolved.length }})
				</Button>
				<CommentList
					v-if="showResolved"
					label="Resolved comments"
					:comments="resolved"
					:fields="fields"
					:is-busy="commentsState.isBusy"
					@change="change"
					@cancel="focusBody"
				/>
			</div>
			<div class="popover-actions"><DialogClose>Close</DialogClose></div>
		</DialogContent>
	</Dialog>
</template>

<style scoped>
.muted {
	color: var(--muted-fg);
}

.start {
	align-self: start;
}
</style>
