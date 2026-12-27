<script setup lang="ts">
/**
 * Added to the page below, so that they never apply to the admin ui: that has styles of its own, and also uses `data-slot`
 * attributes, which the first one selects. Without `?raw`, `nuxt dev` adds stylesheets to all pages.
 */
import uiStyles from "@ui-sdk/core/web.css?raw";

import siteStyles from "../styles/site.css?raw";

const route = useRoute();
const isPreview = computed(() => route.query.preview !== undefined);

useHead({
	htmlAttrs: { lang: "en" },
	link: [{ rel: "icon", href: "/logo.svg" }],
	style: [uiStyles, siteStyles],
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
			<!-- Loads the page anew, since the styles of the site, and the admin ui, must not mix. -->
			<a href="/admin">Admin</a>
		</nav>
		<main>
			<slot />
		</main>
	</div>
</template>
