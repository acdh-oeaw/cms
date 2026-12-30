<script setup lang="ts">
import { createError, navigateTo, useFetch, useRoute } from "nuxt/app";
import { defineAsyncComponent, onMounted, shallowRef } from "vue";

import { getPageTitle } from "../../admin/shared/messages.ts";
import type { AdminPageResult } from "../load-page.ts";
import AdminLayout from "./admin-layout.vue";
import CollectionView from "./collection-view.vue";
import DashboardView from "./dashboard-view.vue";
import LoginView from "./login-view.vue";
import MediaDetails from "./media-details.vue";
import MediaLibraryView from "./media-library-view.vue";
import { useAdminHead } from "./use-admin-head.ts";

/** All pages of the admin ui. All links in it load the page anew. */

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

useAdminHead(page != null ? { title: getPageTitle(page.title), brand: page.brand } : undefined);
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
