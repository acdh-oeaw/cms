<script setup lang="ts">
import { onErrorCaptured, shallowRef, watch } from "vue";

/** A mistake in a component of the app must not take the whole editor down, with unsaved changes. */
const props = defineProps<{
	/** Tries again when this changes. */
	resetKey?: unknown;
}>();

const hasError = shallowRef(false);

onErrorCaptured((error) => {
	console.error(error);
	hasError.value = true;

	return false;
});

watch(
	() => props.resetKey,
	() => {
		hasError.value = false;
	},
);
</script>

<template>
	<slot v-if="!hasError" />
	<slot v-else name="fallback" />
</template>
