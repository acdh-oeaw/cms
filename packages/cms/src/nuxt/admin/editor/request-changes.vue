<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { maxReviewNoteLength } from "../../../editor/public.ts";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/vue/dialog";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/vue/field";
import { Textarea } from "@ui-sdk/vue/textarea";

/** Asks what should be changed. Must not be in the form of the entry. */
const emit = defineEmits<{ confirm: [note: string] }>();
const open = defineModel<boolean>("open", { required: true });

const note = shallowRef("");
watch(open, (isOpen) => {
	if (isOpen) {
		note.value = "";
	}
});
</script>

<template>
	<Dialog v-model:open="open">
		<DialogBackdrop />
		<DialogContent>
			<DialogTitle>Request changes?</DialogTitle>
			<Field>
				<FieldLabel>What should be changed?</FieldLabel>
				<FieldDescription>
					Shown above the draft, until a review is requested again.
				</FieldDescription>
				<Textarea v-model:value="note" :maxlength="maxReviewNoteLength" />
			</Field>
			<div class="popover-actions">
				<DialogClose>Cancel</DialogClose>
				<DialogClose
					data-variant="solid"
					:disabled="note.trim() === ''"
					@click="emit('confirm', note)"
				>
					Request changes
				</DialogClose>
			</div>
		</DialogContent>
	</Dialog>
</template>
