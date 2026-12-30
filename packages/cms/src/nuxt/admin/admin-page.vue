<script setup lang="ts">
import uiStyles from "@ui-sdk/core/web.css?raw";
import { createError, navigateTo, useFetch, useHead, useRoute } from "nuxt/app";
import { styles as appStyles } from "virtual:acdh-cms/styles";
import { defineAsyncComponent, onMounted, shallowRef } from "vue";

import { getPageTitle } from "../../admin/shared/messages.ts";
import adminStyles from "../../admin/styles/admin.css?raw";
import type { AdminPageResult } from "../load-page.ts";
import AdminLayout from "./admin-layout.vue";
import CollectionView from "./collection-view.vue";
import componentStyles from "./components.css?raw";
import DashboardView from "./dashboard-view.vue";
import LoginView from "./login-view.vue";
import MediaDetails from "./media-details.vue";
import MediaLibraryView from "./media-library-view.vue";
import uiTheme from "./ui-sdk.css?raw";
import { useOwnStyles } from "./use-own-styles.ts";

/** All pages of the admin ui. All links in it load the page anew. */

useOwnStyles();

/** Only loaded, and rendered in the browser. */
const EntryEditor = defineAsyncComponent(() => import("./editor/entry-editor.vue"));
const isMounted = shallowRef(false);
onMounted(() => {
	isMounted.value = true;
});

const { data, error } = await useFetch<AdminPageResult>("/api/cms/admin-page", {
	key: "acdh-cms-admin-page",
	query: { url: useRoute().fullPath },
});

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

useHead({
	title: page != null ? `${getPageTitle(page.title)} | ${page.brand.name}` : undefined,
	titleTemplate: "%s",
	htmlAttrs: { lang: "en-GB", dir: "ltr" },
	meta: [
		{ name: "robots", content: "noindex, nofollow" },
		{ name: "color-scheme", content: "light" },
	],
	link: page?.brand.icon != null ? [{ rel: "icon", href: page.brand.icon }] : [],
	/**
	 * The styles of ui sdk are in a layer after the reset of the admin ui, and before its classes. They cannot stay in their
	 * own layer, since ui sdk adds that before all others in the browser.
	 *
	 * The styles of the site do not apply, see `runtime/admin-styles.ts`.
	 */
	style: [
		"@layer properties, theme, base, admin-ui, components, utilities;",
		adminStyles,
		`@layer admin-ui { ${uiStyles} }`,
		uiTheme,
		componentStyles,
		...appStyles,
	].map((innerHTML, index) => {
		return { key: `acdh-cms-${String(index)}`, innerHTML, "data-acdh-cms": "" };
	}),
});
</script>

<template>
	<template v-if="page != null">
		<LoginView v-if="page.view === 'login'" v-bind="page.props" />
		<AdminLayout v-else-if="page.navigation != null" :navigation="page.navigation">
			<DashboardView v-if="page.view === 'dashboard'" v-bind="page.props" />
			<CollectionView v-else-if="page.view === 'collection'" v-bind="page.props" />
			<template v-else-if="page.view === 'editor'">
				<EntryEditor v-if="isMounted" :editor="page.props" />
			</template>
			<MediaLibraryView v-else-if="page.view === 'media-library'" v-bind="page.props" />
			<template v-else>
				<MediaDetails v-bind="page.props.details" />
				<EntryEditor v-if="isMounted" :editor="page.props.editor" />
			</template>
		</AdminLayout>
	</template>
</template>
