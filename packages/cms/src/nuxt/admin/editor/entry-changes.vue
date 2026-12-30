<script setup lang="ts">
import { getChangesDescription } from "../../../admin/shared/messages.ts";
import { FileDiff } from "@lucide/vue";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/vue/dialog";

import ChangesList from "./changes-list.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

/** A button, which opens a dialog with what changed since the entry was published. */
const { state, actions } = useEntryEditor();

/** Not in the form of the entry. */
const container = document.body;
</script>

<template>
	<Dialog>
		<DialogTrigger>
			<FileDiff aria-hidden="true" />
			Show changes
		</DialogTrigger>
		<DialogBackdrop :container="container" />
		<DialogContent :container="container" class="wide-dialog">
			<DialogTitle>Changes</DialogTitle>
			<DialogDescription>{{ getChangesDescription(state) }}</DialogDescription>
			<div class="dialog-body"><ChangesList :changes="actions.getChanges()" /></div>
			<div class="popover-actions"><DialogClose>Close</DialogClose></div>
		</DialogContent>
	</Dialog>
</template>
