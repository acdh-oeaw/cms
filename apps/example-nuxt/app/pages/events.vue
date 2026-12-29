<script setup lang="ts">
import type handler from "../../server/api/content/events.get.ts";

const data = await useContent<Awaited<ReturnType<typeof handler>>>("events");

useHead({ title: "Upcoming events" });
</script>

<template>
	<div>
		<h1>Upcoming events</h1>
		<ul>
			<li v-for="event of data" :key="event.id">
				{{ event.title }} ({{ event.date }}<template v-if="event.isOnline">, online</template
				><template v-if="event.isCancelled">, cancelled</template>)
				<RichText v-if="event.description != null" :value="event.description" />
				<ul v-if="event.talks.length > 0">
					<li v-for="talk of event.talks" :key="talk.id">{{ talk.title }}</li>
				</ul>
			</li>
		</ul>
	</div>
</template>
