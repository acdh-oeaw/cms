<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button";
import { Field, FieldLabel } from "@ui-sdk/vue/field";
import { Input } from "@ui-sdk/vue/input";

import type handler from "../../server/api/content/search.get.ts";

const { q } = useRoute().query;
const query = typeof q === "string" ? q : "";
const results = await useContent<Awaited<ReturnType<typeof handler>>>("search", { q: query });

useHead({ title: "Search" });
</script>

<template>
	<div>
		<h1>Search</h1>
		<!-- Loads the page anew, so it also works without javascript. -->
		<form action="/search">
			<Field>
				<FieldLabel>Search the news</FieldLabel>
				<Input type="search" name="q" :default-value="query" />
			</Field>
			<Button type="submit">Search</Button>
		</form>
		<template v-if="results != null">
			<p>{{ results.total }} results</p>
			<ul>
				<li v-for="hit of results.hits" :key="hit.document.id">
					<NuxtLink :to="hit.document.url">{{ hit.document.title }}</NuxtLink>
					<p>
						<template v-for="(segment, index) of hit.snippet" :key="index">
							<mark v-if="segment.highlight">{{ segment.text }}</mark>
							<template v-else>{{ segment.text }}</template>
						</template>
					</p>
				</li>
			</ul>
		</template>
	</div>
</template>

<style scoped>
form {
	display: flex;
	gap: 0.5rem;
	align-items: end;
}
</style>
