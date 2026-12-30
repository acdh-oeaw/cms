<script setup lang="ts">
/** Shown instead of a list without items. */
</script>

<template>
	<div class="empty"><slot /></div>
</template>

<style scoped>
.empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 1rem;
	padding: 2.5rem;
	border: 1px dashed var(--input);
	border-radius: var(--radius);
	color: var(--muted-fg);
	font-size: 0.875rem;
	text-align: center;
}
</style>
