<script setup lang="ts">
import { createError, useFetch, useRoute } from "nuxt/app";

import AdminLayout from "./admin-layout.vue";
import type { AdminNavigation } from "./types.ts";
import { useAdminHead } from "./use-admin-head.ts";

/** Around pages of the app itself, below `/admin`. */
const props = defineProps<{ title: string }>();

const url = useRoute().fullPath;
const { data: navigation, error } = await useFetch<AdminNavigation>("/api/cms/admin-navigation", {
	key: "acdh-cms-admin-navigation",
	query: { url },
});

if (navigation.value == null) {
	throw createError({ status: error.value?.status ?? 500, fatal: true });
}

useAdminHead({ title: props.title, brand: navigation.value.brand });
</script>

<template>
	<AdminLayout v-if="navigation != null" :navigation="navigation"><slot /></AdminLayout>
</template>
