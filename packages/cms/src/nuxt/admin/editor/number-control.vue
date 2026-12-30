<script setup lang="ts">
import { ref, watch } from "vue";
import { Input } from "@ui-sdk/vue/input";

/**
 * Not the number input of ui sdk, which rounds what is entered to its step, instead of leaving it to the validation of the
 * field.
 */
const props = defineProps<{ value: unknown }>();
const emit = defineEmits<{ change: [value: number | undefined] }>();

const format = (value: unknown): string => (typeof value === "number" ? String(value) : "");

/** Kept as entered, e.g. "1.0" on the way to "1.05". */
const text = ref(format(props.value));

const parse = (value: string): number | undefined => (value !== "" ? Number(value) : undefined);

watch(
	() => props.value,
	(value) => {
		if (value !== parse(text.value)) {
			text.value = format(value);
		}
	},
);

function onChange(next: string): void {
	text.value = next;
	emit("change", parse(next));
}
</script>

<template>
	<Input type="number" step="any" class="number" :value="text" @value-change="onChange" />
</template>

<style scoped>
.number {
	max-inline-size: 15rem;
}
</style>
