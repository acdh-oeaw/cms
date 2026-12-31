<script setup lang="ts">
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/vue/tooltip";

/**
 * Shows what a button with only an icon does. The button gets the props of the slot, and needs the same text as its
 * `aria-label`.
 */
defineProps<{ label: string }>();
defineSlots<{ default: (props: { trigger: Record<string, unknown> }) => unknown }>();

/** Without the slot, which has the styles of a button of its own. */
function getTriggerProps(props: Record<string, unknown>): Record<string, unknown> {
	const { "data-slot": _, ...trigger } = props;

	return trigger;
}
</script>

<template>
	<Tooltip type="label">
		<TooltipTrigger>
			<template #render="{ props: trigger }"><slot :trigger="getTriggerProps(trigger)" /></template>
		</TooltipTrigger>
		<TooltipContent>{{ label }}</TooltipContent>
	</Tooltip>
</template>
