<script setup lang="ts">
/** Added to the page below, so that they never apply to the site, see `layouts/default.vue`. */
import adminStyles from "@acdh-oeaw/cms/admin/admin.css?raw";
import { getPageTitle } from "@acdh-oeaw/cms/admin/messages";

import type { loadAdminPage } from "../../../server/admin/load-page.ts";
import adminTheme from "../../styles/admin.css?raw";

/**
 * All pages of the admin ui. Their data is loaded on the server, and they are rendered in the browser. All links in the
 * admin ui load the page anew.
 */
definePageMeta({ layout: false });

const { data, error } = await useFetch<Awaited<ReturnType<typeof loadAdminPage>>>(
	"/api/admin/page",
	{ query: { url: useRoute().fullPath } },
);

if (data.value == null) {
	throw createError({ status: error.value?.status ?? 500, fatal: true });
}

if (data.value.type === "not-found") {
	throw createError({ status: 404, fatal: true });
}

if (data.value.type === "redirect") {
	await navigateTo(data.value.location, { external: true });
}

const page = data.value.type === "ok" ? data.value : undefined;
const container = useTemplateRef("container");

useHead({
	title: page != null ? `${getPageTitle(page.title)} | ${page.brand.name}` : undefined,
	htmlAttrs: { lang: "en-GB" },
	meta: [
		{ name: "robots", content: "noindex, nofollow" },
		{ name: "color-scheme", content: "light" },
	],
	link: [{ rel: "icon", href: page?.brand.icon }],
	style: [adminStyles, adminTheme],
});

let unmount: (() => void) | undefined;

onMounted(async () => {
	/** Only loaded in the browser. */
	const { renderPage } = await import("../../admin/render-page.ts");

	if (page != null && container.value != null) {
		unmount = renderPage(container.value, page);
	}
});

onBeforeUnmount(() => {
	unmount?.();
});
</script>

<template>
	<div ref="container" />
</template>
