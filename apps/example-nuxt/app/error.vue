<script setup lang="ts">
import type { NuxtError } from "#app";

/** Must not read content, which may be what failed. */
const props = defineProps<{ error: NuxtError }>();

const isNotFound = props.error.status === 404;
const title = isNotFound ? "Page not found" : "Something went wrong";

useHead({ title });
</script>

<template>
	<main>
		<h1>{{ title }}</h1>
		<p v-if="!isNotFound">This page could not be loaded. Please try again later.</p>
		<!-- Loads the page anew, instead of navigating while the error is shown. -->
		<p><a href="/">Home</a></p>
	</main>
</template>
