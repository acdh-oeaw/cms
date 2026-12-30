<script setup lang="ts" generic="TItem extends { href: string }">
import { ChevronRight } from "@lucide/vue";

/** Rows which are links, with a title, details below, and badges at the end. */
defineProps<{ items: ReadonlyArray<TItem> }>();
defineSlots<{
	title: (props: { item: TItem }) => unknown;
	details: (props: { item: TItem }) => unknown;
	badges: (props: { item: TItem }) => unknown;
}>();
</script>

<template>
	<ul role="list">
		<li v-for="item in items" :key="item.href">
			<a :href="item.href">
				<span class="text">
					<span class="title"><slot name="title" :item="item" /></span>
					<span class="details"><slot name="details" :item="item" /></span>
				</span>
				<span class="badges">
					<slot name="badges" :item="item" />
					<ChevronRight aria-hidden="true" class="chevron" />
				</span>
			</a>
		</li>
	</ul>
</template>

<style scoped>
ul {
	overflow: hidden;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--card);
}

li + li {
	border-block-start: 1px solid var(--border);
}

a {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.25rem 1rem;
	padding: 0.75rem 1rem;
}

a:hover {
	background: var(--muted);
}

a:focus-visible {
	outline: 2px solid var(--ring);
	outline-offset: -2px;
}

.text {
	display: flex;
	flex-direction: column;
	min-inline-size: 0;
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.title,
.details {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.title {
	font-weight: 500;
}

.details {
	color: var(--muted-fg);
}

.badges {
	display: flex;
	align-items: center;
	gap: 0.5rem;
}

.chevron {
	inline-size: 1rem;
	block-size: 1rem;
	color: var(--muted-fg);
}
</style>
