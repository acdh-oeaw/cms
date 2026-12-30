<script setup lang="ts">
defineProps<{ title: string; description: string }>();
</script>

<template>
	<div class="header">
		<div>
			<h1>{{ title }}</h1>
			<p>{{ description }}</p>
		</div>
		<slot />
	</div>
</template>

<style scoped>
.header {
	display: flex;
	flex-wrap: wrap;
	align-items: end;
	justify-content: space-between;
	gap: 1rem;
	margin-block-end: 2rem;
}

h1 {
	font-size: 1.5rem;
	font-weight: 600;
	line-height: 2rem;
}

p {
	margin-block-start: 0.25rem;
	color: var(--muted-fg);
	font-size: 0.875rem;
	line-height: 1.5rem;
}
</style>
