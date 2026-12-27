<script setup lang="ts">
import type handler from "../../../server/api/content/news/index.get.ts";

const data = await useContent<Awaited<ReturnType<typeof handler>>>("news");

useHead({ title: "News" });
</script>

<template>
	<div>
		<h1>News</h1>
		<ul>
			<li v-for="entry of data" :key="entry.id">
				<NuxtLink :to="`/news/${entry.id}`">{{ entry.title }}</NuxtLink> ({{
					entry.publicationDate
				}})
			</li>
		</ul>
	</div>
</template>
