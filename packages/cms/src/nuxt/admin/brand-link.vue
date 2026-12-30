<script setup lang="ts">
import type { Brand } from "../../admin/pages-public.ts";

defineProps<{ brand: Brand }>();
</script>

<template>
	<a href="/admin">
		<img v-if="brand.logo != null" :src="brand.logo" alt="" />
		<span>{{ brand.name }}</span>
	</a>
</template>

<style scoped>
a {
	display: inline-flex;
	align-items: center;
	gap: 0.5rem;
	border-radius: calc(var(--radius) * 0.6);
	color: var(--fg);
	font-weight: 600;
}

a:focus-visible {
	outline: 2px solid var(--ring);
	outline-offset: 2px;
}

img {
	inline-size: 1.5rem;
	block-size: 1.5rem;
}
</style>
