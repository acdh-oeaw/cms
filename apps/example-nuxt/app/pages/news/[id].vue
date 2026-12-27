<script setup lang="ts">
import type handler from "../../../server/api/content/news/[id].get.ts";

const { id } = useRoute().params as { id: string };
const data = await useContent<Awaited<ReturnType<typeof handler>>>(
	`news/${encodeURIComponent(id)}`,
);

useHead({ title: () => data.value.title });
</script>

<template>
	<div>
		<h1>{{ data.title }}</h1>
		<p>{{ [data.publicationDate, ...data.authors].join(", ") }}</p>
		<p>{{ data.summary }}</p>
		<CmsImage v-if="data.image != null" :id="data.image" loading="eager" />
		<ContentText :value="data.content" />
		<ContentFootnotes :footnotes="data.footnotes" />
	</div>
</template>
