<script setup lang="ts">
const route = useRoute();
const isPreview = computed(() => route.query.preview !== undefined);

useHead({
	htmlAttrs: { lang: "en" },
	link: [{ rel: "icon", href: "/logo.svg" }],
});
</script>

<template>
	<div class="site">
		<p v-if="isPreview" role="status">
			Preview with drafts. <a :href="route.path">Exit preview</a>
		</p>
		<nav>
			<NuxtLink to="/">Home</NuxtLink> | <NuxtLink to="/about">About</NuxtLink> |
			<NuxtLink to="/news">News</NuxtLink> | <NuxtLink to="/events">Events</NuxtLink> |
			<NuxtLink to="/search">Search</NuxtLink> |
			<NuxtLink to="/admin">Admin</NuxtLink>
		</nav>
		<main>
			<slot />
		</main>
	</div>
</template>
