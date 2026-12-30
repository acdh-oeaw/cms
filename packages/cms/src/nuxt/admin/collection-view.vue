<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { getEntryList } from "../../admin/shared/entry-list.ts";
import {
	entryStatusLabels,
	getEntryCount,
	getEntryListDescription,
	getInvalidEntryLabel,
	getMissingTranslations,
} from "../../admin/shared/messages.ts";
import { ChevronDown, CircleAlert, Plus, X } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import { Input, InputClear, InputGroup } from "@ui-sdk/vue/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/vue/select";

import ButtonLink from "./button-link.vue";
import EmptyState from "./empty-state.vue";
import LinkList from "./link-list.vue";
import PageHeader from "./page-header.vue";
import StatusBadge from "./status-badge.vue";
import type { CollectionProps } from "../../admin/pages-public.ts";
import { useEntryFilter } from "./use-entry-filter.ts";

const props = defineProps<CollectionProps>();

const { filter, setFilter, isMounted } = useEntryFilter();
const list = computed(() => getEntryList(props, filter.value));

const query = computed({
	get: () => filter.value.query,
	set: (value) => {
		setFilter({ ...filter.value, query: value });
	},
});

const allOption = "all";
const statusItems = computed(() => [
	{ value: allOption, label: "All entries" },
	...list.value.statuses.map(({ status, count }) => {
		return { value: status, label: `${entryStatusLabels[status]} (${String(count)})` };
	}),
]);
const status = computed({
	get: () => filter.value.status ?? allOption,
	set: (value) => {
		const item = list.value.statuses.find((item) => item.status === value);

		setFilter({ ...filter.value, status: item?.status });
	},
});

const languageItems = computed(() => [
	{ id: null, label: "All languages", isSelected: list.value.language == null },
	...props.languages,
]);

const search = useTemplateRef<HTMLElement>("search");

function showAll(): void {
	setFilter({ query: "" });
	/** The button for this is gone then. */
	search.value?.querySelector("input")?.focus();
}
</script>

<template>
	<PageHeader :title="label" :description="getEntryListDescription(list)">
		<ButtonLink :href="list.newEntryHref" variant="solid">
			<Plus aria-hidden="true" />
			New entry
		</ButtonLink>
	</PageHeader>

	<nav v-if="languages.length > 0" aria-label="Languages">
		<a
			v-for="item in languageItems"
			:key="item.id ?? allOption"
			:href="list.getLanguageHref(item.id)"
			:aria-current="item.isSelected ? 'page' : undefined"
			>{{ item.label }}</a
		>
	</nav>

	<!-- Only work in the browser, so they are hidden until then. -->
	<div v-if="list.total > 0" class="filter" :class="{ pending: !isMounted }">
		<div ref="search" class="search">
			<InputGroup>
				<!-- Not of type "search", which has another button to clear it in some browsers. -->
				<Input
					v-model="query"
					role="searchbox"
					aria-label="Search entries"
					placeholder="Search by title, or id…"
				/>
				<InputClear aria-label="Clear search"><X aria-hidden="true" /></InputClear>
			</InputGroup>
		</div>
		<Select v-if="list.statuses.length > 0" v-model="status" :items="statusItems">
			<SelectTrigger aria-label="Show">
				<SelectValue />
				<ChevronDown aria-hidden="true" />
			</SelectTrigger>
			<SelectContent>
				<SelectItem v-for="item in statusItems" :key="item.value" :value="item.value">
					{{ item.label }}
				</SelectItem>
			</SelectContent>
		</Select>
		<p role="status">
			<template v-if="list.isFiltered">
				{{ list.items.length }} of {{ getEntryCount(list.total) }}
			</template>
		</p>
	</div>

	<EmptyState v-if="list.total === 0">No entries yet.</EmptyState>
	<EmptyState v-else-if="list.items.length === 0">
		No entries match.
		<Button @click="showAll">Show all entries</Button>
	</EmptyState>
	<LinkList v-else :items="list.items">
		<template #title="{ item }">{{ item.entry.label }}</template>
		<template #details="{ item }">
			<span class="id">{{ item.entry.id }}</span>
		</template>
		<template #badges="{ item: { entry, isUntranslated } }">
			<StatusBadge
				v-if="!entry.isValid"
				:intent="entry.status === 'published' ? 'danger' : 'warning'"
			>
				<CircleAlert aria-hidden="true" />
				{{ getInvalidEntryLabel(entry.status) }}
			</StatusBadge>
			<StatusBadge v-if="isUntranslated">
				{{
					list.language != null
						? "Not translated"
						: getMissingTranslations(entry.missingTranslations, languages.length)
				}}
			</StatusBadge>
			<StatusBadge
				v-if="entry.status !== 'published'"
				:intent="entry.status === 'changed' ? 'warning' : undefined"
			>
				{{ entryStatusLabels[entry.status] }}
			</StatusBadge>
		</template>
	</LinkList>
</template>

<style scoped>
nav {
	display: flex;
	flex-wrap: wrap;
	gap: 0.25rem;
	margin-block-end: 1rem;
	font-size: 0.875rem;
	line-height: 1.25rem;
}

nav a {
	padding: 0.375rem 0.75rem;
	border-radius: var(--radius);
	font-weight: 500;
}

nav a:hover,
nav a[aria-current] {
	background: var(--secondary);
	color: var(--secondary-fg);
}

nav a:focus-visible {
	outline: 2px solid var(--ring);
}

.filter {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	margin-block-end: 1rem;
}

.filter.pending {
	visibility: hidden;
}

.search {
	inline-size: min(20rem, 100%);
}

.filter p {
	margin-inline-start: auto;
	color: var(--muted-fg);
	font-size: 0.875rem;
}

.id {
	font-family: ui-monospace, monospace;
	font-size: 0.75rem;
}
</style>
