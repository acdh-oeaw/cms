<script setup lang="ts">
import { getDashboard } from "@acdh-oeaw/cms/admin/dashboard";
import {
	getReviewDescription,
	navigationSections,
	reviewLabels,
} from "@acdh-oeaw/cms/admin/messages";
import { Eye } from "@lucide/vue";

import ButtonLink from "./button-link.vue";
import EmptyState from "./empty-state.vue";
import LinkList from "./link-list.vue";
import NavigationIcon from "./navigation-icon.vue";
import PageHeader from "./page-header.vue";
import StatusBadge from "./status-badge.vue";
import type { DashboardProps } from "@acdh-oeaw/cms/admin/pages";

const props = defineProps<DashboardProps>();

const dashboard = computed(() => getDashboard(props));

const reviewIntents = {
	approved: "success",
	"changes-requested": "warning",
	requested: "info",
} as const;
</script>

<template>
	<PageHeader title="Dashboard" description="Edit the website's content, and manage its media." />
	<ul class="cards" role="list">
		<li v-for="item in dashboard.items" :key="item.href">
			<a :href="item.href">
				<span class="icon"><NavigationIcon :name="item.icon" /></span>
				<span class="text">
					<span class="title">{{ item.label }}</span>
					<span class="details">{{ item.description }}</span>
				</span>
			</a>
		</li>
	</ul>

	<section aria-labelledby="drafts-heading">
		<div class="heading">
			<h2 id="drafts-heading">Unpublished drafts</h2>
			<StatusBadge v-if="dashboard.reviewCount > 0" intent="info">
				{{ dashboard.reviewCount }} ready for review
			</StatusBadge>
			<ButtonLink
				v-if="drafts.length > 0"
				class="preview"
				:href="previewUrl"
				target="_blank"
				rel="noreferrer"
			>
				<Eye aria-hidden="true" />
				Preview site with drafts
			</ButtonLink>
		</div>
		<EmptyState v-if="drafts.length === 0">There are no unpublished drafts.</EmptyState>
		<LinkList v-else :items="drafts">
			<template #title="{ item }">{{ item.label }}</template>
			<template #details="{ item }">
				<!-- In the time zone of the server, which the browser may not be in when hydrating. -->
				<span v-if="item.review != null" data-allow-mismatch="text">{{
					getReviewDescription(item.review)
				}}</span>
			</template>
			<template #badges="{ item }">
				<StatusBadge v-if="item.review != null" :intent="reviewIntents[item.review.status]">
					{{ reviewLabels[item.review.status] }}
				</StatusBadge>
				<StatusBadge>{{ item.section ?? navigationSections.site }}</StatusBadge>
			</template>
		</LinkList>
	</section>
</template>

<style scoped>
.cards {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
	gap: 1rem;
}

.cards a {
	display: flex;
	align-items: center;
	gap: 1rem;
	padding: 1rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--card);
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.cards a:hover {
	border-color: var(--input);
	background: var(--muted);
}

.cards a:focus-visible {
	outline: 2px solid var(--ring);
	outline-offset: 2px;
}

.icon {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	inline-size: 2.5rem;
	block-size: 2.5rem;
	border-radius: var(--radius);
	background: var(--primary-subtle);
	color: var(--primary-subtle-fg);
}

.icon svg {
	inline-size: 1.25rem;
	block-size: 1.25rem;
}

.text {
	display: flex;
	flex-direction: column;
	min-inline-size: 0;
}

.title {
	overflow: hidden;
	font-weight: 500;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.details {
	color: var(--muted-fg);
}

section {
	margin-block-start: 3rem;
}

.heading {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.75rem;
	margin-block-end: 1rem;
}

h2 {
	font-size: 1.125rem;
	font-weight: 600;
}

.preview {
	margin-inline-start: auto;
}
</style>
