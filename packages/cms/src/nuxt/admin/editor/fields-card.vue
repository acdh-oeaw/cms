<script setup lang="ts">
/** Around a group of fields of the entry. */
defineSlots<{ default?: () => unknown }>();
</script>

<template>
	<div class="card"><slot /></div>
</template>

<style scoped>
.card {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
	padding: 1.5rem;
	border: 1px solid var(--border);
	border-radius: calc(var(--radius) * 1.4);
	background: var(--card);
}
</style>
