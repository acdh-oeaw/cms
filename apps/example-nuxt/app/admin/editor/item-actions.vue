<script setup lang="ts">
import { ArrowDown, ArrowUp, Copy, Trash2 } from "@lucide/vue";

import { SortableDown, SortableUp } from "./sortable-list.ts";

defineProps<{ itemKey: string; label: string }>();
const emit = defineEmits<{ duplicate: []; remove: [] }>();
</script>

<template>
	<div class="actions">
		<SortableUp :value="itemKey" :aria-label="`Move ${label} up`" class="icon-button">
			<ArrowUp aria-hidden="true" />
		</SortableUp>
		<SortableDown :value="itemKey" :aria-label="`Move ${label} down`" class="icon-button">
			<ArrowDown aria-hidden="true" />
		</SortableDown>
		<button
			type="button"
			:aria-label="`Duplicate ${label}`"
			class="icon-button"
			@click="emit('duplicate')"
		>
			<Copy aria-hidden="true" />
		</button>
		<button
			type="button"
			:aria-label="`Remove ${label}`"
			class="icon-button"
			@click="emit('remove')"
		>
			<Trash2 aria-hidden="true" />
		</button>
	</div>
</template>

<style scoped>
.actions {
	display: flex;
	flex-shrink: 0;
	gap: 0.125rem;
	margin-inline-start: auto;
}
</style>
