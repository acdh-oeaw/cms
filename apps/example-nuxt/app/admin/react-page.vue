<script setup lang="ts">
import type { ReactPage } from "./types.ts";

/** Rendered in the browser only. */
const props = defineProps<{ page: ReactPage }>();

const container = useTemplateRef("container");
let unmount: (() => void) | undefined;
let isUnmounted = false;

onMounted(async () => {
	const { renderPage } = await import("./render-react-page.ts");

	if (!isUnmounted && container.value != null) {
		unmount = renderPage(container.value, props.page);
	}
});

onBeforeUnmount(() => {
	isUnmounted = true;
	unmount?.();
});
</script>

<template>
	<div ref="container" />
</template>
