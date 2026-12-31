<script setup lang="ts">
import { ArrowDown, ArrowUp, Copy, Trash2 } from "@lucide/vue";

import IconTooltip from "./icon-tooltip.vue";
import { SortableDown, SortableUp } from "./sortable-list.ts";

defineProps<{ itemKey: string; label: string }>();
const emit = defineEmits<{ duplicate: []; remove: [] }>();
</script>

<template>
	<div class="actions">
		<IconTooltip v-slot="{ trigger }" :label="`Move ${label} up`">
			<SortableUp
				v-bind="trigger"
				:value="itemKey"
				:aria-label="`Move ${label} up`"
				class="icon-button"
			>
				<ArrowUp aria-hidden="true" />
			</SortableUp>
		</IconTooltip>
		<IconTooltip v-slot="{ trigger }" :label="`Move ${label} down`">
			<SortableDown
				v-bind="trigger"
				:value="itemKey"
				:aria-label="`Move ${label} down`"
				class="icon-button"
			>
				<ArrowDown aria-hidden="true" />
			</SortableDown>
		</IconTooltip>
		<IconTooltip v-slot="{ trigger }" :label="`Duplicate ${label}`">
			<button
				v-bind="trigger"
				type="button"
				:aria-label="`Duplicate ${label}`"
				class="icon-button"
				@click="emit('duplicate')"
			>
				<Copy aria-hidden="true" />
			</button>
		</IconTooltip>
		<IconTooltip v-slot="{ trigger }" :label="`Remove ${label}`">
			<button
				v-bind="trigger"
				type="button"
				:aria-label="`Remove ${label}`"
				class="icon-button"
				@click="emit('remove')"
			>
				<Trash2 aria-hidden="true" />
			</button>
		</IconTooltip>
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
