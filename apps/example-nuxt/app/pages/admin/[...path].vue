<script setup lang="ts">
/** Added to the page below, so that they never apply to the site, see `layouts/default.vue`. */
import adminStyles from "@acdh-oeaw/cms/admin/admin.css?raw";
import { getPageTitle } from "@acdh-oeaw/cms/admin/messages";
import uiStyles from "@ui-sdk/core/web.css?raw";

import type { loadAdminPage } from "../../../server/admin/load-page.ts";
import AdminLayout from "../../admin/admin-layout.vue";
import CollectionView from "../../admin/collection-view.vue";
import DashboardView from "../../admin/dashboard-view.vue";
import LoginView from "../../admin/login-view.vue";
import ReactPage from "../../admin/react-page.vue";
import { isReactPage } from "../../admin/types.ts";
import adminTheme from "../../styles/admin.css?raw";
import uiTheme from "../../styles/admin-ui-sdk.css?raw";

/** Only loaded, and rendered in the browser. */
const EntryEditor = defineAsyncComponent(() => import("../../admin/editor/entry-editor.vue"));

/** All pages of the admin ui. All links in it load the page anew, since pages have different styles. */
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

useHead({
	title: page != null ? `${getPageTitle(page.title)} | ${page.brand.name}` : undefined,
	htmlAttrs: { lang: "en-GB" },
	meta: [
		{ name: "robots", content: "noindex, nofollow" },
		{ name: "color-scheme", content: "light" },
	],
	link: [{ rel: "icon", href: page?.brand.icon }],
	/**
	 * The styles of ui sdk are in a layer after the reset of the admin ui, and before its classes. They cannot stay in their
	 * own layer, since ui sdk adds that before all others in the browser. They are only on pages without react components,
	 * which use some of the same `data-slot` attributes, and would get e.g. borders from them. Once all pages are in vue, they
	 * can be on all of them.
	 */
	style: [
		"@layer properties, theme, base, admin-ui, components, utilities;",
		adminStyles,
		...(page != null && !isReactPage(page) ? [`@layer admin-ui { ${uiStyles} }`, uiTheme] : []),
		adminTheme,
	],
});
</script>

<template>
	<template v-if="page != null">
		<LoginView v-if="page.view === 'login'" v-bind="page.props" />
		<AdminLayout v-else-if="page.navigation != null" :navigation="page.navigation">
			<DashboardView v-if="page.view === 'dashboard'" v-bind="page.props" />
			<CollectionView v-else-if="page.view === 'collection'" v-bind="page.props" />
			<ClientOnly v-else-if="page.view === 'editor'">
				<EntryEditor :editor="page.props" />
			</ClientOnly>
			<ReactPage v-else :page="page" />
		</AdminLayout>
	</template>
</template>
