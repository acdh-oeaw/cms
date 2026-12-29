<script setup lang="ts">
import {
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialog,
} from "@ui-sdk/vue/alert-dialog";

/** Must not be in the form of the entry. */
defineProps<{ title: string; description: string; action: string; isDestructive: boolean }>();
const emit = defineEmits<{ confirm: [] }>();
const open = defineModel<boolean>("open", { required: true });
</script>

<template>
	<AlertDialog v-model:open="open">
		<AlertDialogBackdrop />
		<AlertDialogContent>
			<AlertDialogTitle>{{ title }}</AlertDialogTitle>
			<AlertDialogDescription>{{ description }}</AlertDialogDescription>
			<slot />
			<div class="actions">
				<AlertDialogClose>Cancel</AlertDialogClose>
				<AlertDialogClose
					:data-variant="isDestructive ? 'destructive' : 'solid'"
					@click="emit('confirm')"
				>
					{{ action }}
				</AlertDialogClose>
			</div>
		</AlertDialogContent>
	</AlertDialog>
</template>

<style scoped>
.actions {
	display: flex;
	justify-content: end;
	gap: 0.5rem;
	margin-block-start: 1rem;
}
</style>
