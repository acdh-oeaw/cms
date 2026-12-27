<script setup lang="ts">
import type handler from "../../server/api/content/home.get.ts";

const data = await useContent<Awaited<ReturnType<typeof handler>>>("home");

useHead({ title: () => data.value.title });
</script>

<template>
	<div>
		<h1>{{ data.title }}</h1>
		<p>{{ data.lead }}</p>
		<ContentSections :sections="data.sections" />
		<ContentFootnotes :footnotes="data.footnotes" />
	</div>
</template>
