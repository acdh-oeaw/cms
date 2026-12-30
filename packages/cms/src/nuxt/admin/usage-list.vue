<script setup lang="ts">
import { getEntryUrl } from "../../admin/shared/entry-list.ts";
import type { UsageSummary } from "../../admin/pages-public.ts";

import StatusBadge from "./status-badge.vue";

/** Links to entries which use another one. */
defineProps<{
	usages: ReadonlyArray<UsageSummary>;
	/** Where leaving the page would lose changes. */
	openInNewTab?: boolean;
}>();
</script>

<template>
	<ul role="list">
		<li v-for="usage in usages" :key="getEntryUrl(usage.target)">
			<a :href="getEntryUrl(usage.target)" :target="openInNewTab ? '_blank' : undefined">{{
				usage.label
			}}</a>
			<StatusBadge v-if="usage.isDraft">Draft</StatusBadge>
		</li>
	</ul>
</template>

<style scoped>
li {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	font-size: 0.875rem;
	line-height: 1.5rem;
}

a {
	text-decoration: underline;
}
</style>
