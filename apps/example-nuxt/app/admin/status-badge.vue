<script setup lang="ts">
defineProps<{ intent?: "danger" | "info" | "success" | "warning" }>();
</script>

<template>
	<span class="badge" :data-intent="intent"><slot /></span>
</template>

<style scoped>
.badge {
	display: inline-flex;
	align-items: center;
	gap: 0.25rem;
	padding: 0.125rem 0.5rem;
	border-radius: 999px;
	background: var(--secondary);
	color: var(--secondary-fg);
	font-size: 0.75rem;
	font-weight: 500;
	line-height: 1.25rem;
	white-space: nowrap;
}

.badge[data-intent="danger"] {
	background: var(--danger-subtle);
	color: var(--danger-subtle-fg);
}

.badge[data-intent="info"] {
	background: var(--info-subtle);
	color: var(--info-subtle-fg);
}

.badge[data-intent="success"] {
	background: var(--success-subtle);
	color: var(--success-subtle-fg);
}

.badge[data-intent="warning"] {
	background: var(--warning-subtle);
	color: var(--warning-subtle-fg);
}

.badge :slotted(svg) {
	inline-size: 0.75rem;
	block-size: 0.75rem;
}
</style>
