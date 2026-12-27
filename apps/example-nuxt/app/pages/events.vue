<script setup lang="ts">
import type handler from "../../server/api/content/events.get.ts";

const data = await useContent<Awaited<ReturnType<typeof handler>>>("events");

useHead({ title: "Upcoming events" });
</script>

<template>
	<div>
		<h1>Upcoming events</h1>
		<ul>
			<li v-for="event of data" :key="event.id">{{ event.title }} ({{ event.date }})</li>
		</ul>
	</div>
</template>
