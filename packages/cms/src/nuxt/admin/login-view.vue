<script setup lang="ts">
import { signInErrors } from "../../admin/shared/messages.ts";
import { LogIn } from "@lucide/vue";

import ButtonLink from "./button-link.vue";
import type { LoginProps } from "../../admin/pages-public.ts";

defineProps<LoginProps>();
</script>

<template>
	<main>
		<div class="card">
			<img v-if="brand.logo != null" :src="brand.logo" alt="" />
			<h1>Sign in to {{ brand.name }}</h1>
			<p>Edit the website's content, and manage its media.</p>
			<p v-if="error != null" role="alert">{{ signInErrors[error] }}</p>
			<ButtonLink :href="href" variant="solid">
				<LogIn aria-hidden="true" />
				Sign in with {{ providerLabel }}
			</ButtonLink>
		</div>
	</main>
</template>

<style scoped>
main {
	min-block-size: 100dvh;
	padding: 6rem 1rem 2rem;
	background: var(--muted);
	color: var(--fg);
}

.card {
	display: flex;
	flex-direction: column;
	gap: 1rem;
	max-inline-size: 24rem;
	margin-inline: auto;
	padding: 1.5rem;
	border: 1px solid var(--border);
	border-radius: calc(var(--radius) * 1.4);
	background: var(--card);
	font-size: 0.875rem;
	line-height: 1.5rem;
}

img {
	inline-size: 2rem;
	block-size: 2rem;
}

h1 {
	font-size: 1.125rem;
	font-weight: 600;
}

p {
	color: var(--muted-fg);
}

p[role="alert"] {
	padding: 0.75rem 1rem;
	border-radius: var(--radius);
	background: var(--danger-subtle);
	color: var(--danger-subtle-fg);
}
</style>
