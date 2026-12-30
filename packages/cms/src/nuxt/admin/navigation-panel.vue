<script setup lang="ts">
import {
	getInitials,
	getNavigationLabel,
	navigationSections,
} from "../../admin/shared/messages.ts";
import { LogOut } from "@lucide/vue";

import BrandLink from "./brand-link.vue";
import NavigationIcon from "./navigation-icon.vue";
import type { AdminNavigation } from "./types.ts";

/** The same in the sidebar, and in the drawer on narrow viewports. */
defineProps<{ navigation: AdminNavigation }>();
</script>

<template>
	<div class="panel">
		<div class="brand"><BrandLink :brand="navigation.brand" /></div>
		<nav aria-label="CMS">
			<section
				v-for="section in navigation.sections"
				:key="section.id"
				:aria-label="navigationSections[section.id]"
			>
				<div v-if="navigationSections[section.id] != null" class="label" aria-hidden="true">
					{{ navigationSections[section.id] }}
				</div>
				<ul role="list">
					<li v-for="item in section.items" :key="item.href">
						<a
							:href="item.href"
							:aria-current="item.href === navigation.currentRoute ? 'page' : undefined"
						>
							<NavigationIcon :name="item.icon" />
							<span>{{ getNavigationLabel(item) }}</span>
						</a>
					</li>
				</ul>
			</section>
		</nav>
		<div class="user">
			<template v-if="navigation.userName != null">
				<span class="initials" aria-hidden="true">{{ getInitials(navigation.userName) }}</span>
				<span class="name">{{ navigation.userName }}</span>
			</template>
			<form method="post" action="/api/cms/auth/logout">
				<button type="submit" aria-label="Sign out" title="Sign out">
					<LogOut aria-hidden="true" />
				</button>
			</form>
		</div>
	</div>
</template>

<style scoped>
.panel {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-block-size: 0;
	color: var(--sidebar-fg);
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.brand {
	padding: 1rem;
}

nav {
	flex: 1;
	min-block-size: 0;
	overflow-y: auto;
	padding: 0.25rem 0.5rem;
}

section {
	padding-block: 0.5rem;
}

.label {
	padding: 0.25rem 0.5rem;
	color: var(--muted-fg);
	font-size: 0.75rem;
	font-weight: 500;
}

a {
	display: flex;
	align-items: center;
	gap: 0.75rem;
	padding: 0.375rem 0.5rem;
	border-radius: var(--radius);
}

a svg {
	flex-shrink: 0;
	inline-size: 1rem;
	block-size: 1rem;
	color: var(--muted-fg);
}

a span,
.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

a:hover,
a[aria-current],
button:hover {
	background: var(--sidebar-accent);
	color: var(--sidebar-accent-fg);
}

a[aria-current] {
	font-weight: 500;
}

a[aria-current] svg {
	color: inherit;
}

a:focus-visible,
button:focus-visible {
	outline: 2px solid var(--ring);
	outline-offset: -2px;
}

.user {
	display: flex;
	align-items: center;
	gap: 0.5rem;
	padding: 0.75rem 1rem;
	border-block-start: 1px solid var(--sidebar-border);
}

.initials {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	inline-size: 1.75rem;
	block-size: 1.75rem;
	border-radius: 50%;
	background: var(--primary-subtle);
	color: var(--primary-subtle-fg);
	font-size: 0.6875rem;
	font-weight: 600;
}

form {
	margin-inline-start: auto;
}

button {
	display: grid;
	place-items: center;
	inline-size: 2rem;
	block-size: 2rem;
	border-radius: var(--radius);
	cursor: pointer;
}

button svg {
	inline-size: 1rem;
	block-size: 1rem;
}
</style>
