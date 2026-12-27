<script setup lang="ts">
import type image from "../../server/api/content/images/[id].get.ts";

const props = withDefaults(
	defineProps<{
		/** The id of a media entry. */
		id: string;
		loading?: "eager" | "lazy";
	}>(),
	{ loading: "lazy" },
);

const data = await useContent<Awaited<ReturnType<typeof image>>>(
	`images/${encodeURIComponent(props.id)}`,
);
</script>

<template>
	<img v-if="data != null" v-bind="data" sizes="45rem" :loading="loading" decoding="async" />
</template>
