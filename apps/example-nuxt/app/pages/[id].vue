<script setup lang="ts">
import type handler from "../../server/api/content/pages/[id].get.ts";

const { id } = useRoute().params as { id: string };
const data = await useContent<Awaited<ReturnType<typeof handler>>>(
	`pages/${encodeURIComponent(id)}`,
);

useHead({ title: () => data.value.title });
</script>

<template>
	<div>
		<h1>{{ data.title }}</h1>
		<ContentSections :sections="data.sections" />
		<ContentFootnotes :footnotes="data.footnotes" />
	</div>
</template>
