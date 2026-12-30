<script setup lang="ts">
import { AdminLayout } from "@acdh-oeaw/cms/nuxt/admin-layout";

/** An admin page of the site itself, see the `navigation` option of the module. */
const { data: authors } = await useFetch("/api/authors");
</script>

<template>
	<AdminLayout title="Authors">
		<h1>Authors</h1>
		<table>
			<thead>
				<tr>
					<th scope="col">Name</th>
					<th scope="col">Published news</th>
				</tr>
			</thead>
			<tbody>
				<tr v-for="author in authors" :key="author.id">
					<td>{{ author.name }}</td>
					<td>{{ author.count }}</td>
				</tr>
			</tbody>
		</table>
	</AdminLayout>
</template>

<style scoped>
h1 {
	font-size: 1.5rem;
	font-weight: 600;
}

table {
	inline-size: 100%;
	margin-block-start: 1.5rem;
	font-size: 0.875rem;
}

th,
td {
	padding: 0.75rem;
	border-block-end: 1px solid var(--border);
	text-align: start;
}

th {
	color: var(--muted-fg);
	font-weight: 500;
}
</style>
