<script setup lang="ts">
import { Menu } from "@lucide/vue";
import {
	Drawer,
	DrawerBackdrop,
	DrawerContent,
	DrawerTitle,
	DrawerTrigger,
} from "@ui-sdk/vue/drawer";

import BrandLink from "./brand-link.vue";
import NavigationPanel from "./navigation-panel.vue";
import type { AdminNavigation } from "./types.ts";

/** Around all pages but the one for signing in. */
defineProps<{ navigation: AdminNavigation }>();
</script>

<template>
	<div class="layout">
		<header>
			<Drawer side="left">
				<DrawerTrigger class="admin-drawer-trigger" aria-label="Open navigation">
					<Menu aria-hidden="true" />
				</DrawerTrigger>
				<DrawerBackdrop class="admin-drawer-backdrop" />
				<DrawerContent class="admin-drawer" initial-focus="content">
					<DrawerTitle class="admin-drawer-title">Navigation</DrawerTitle>
					<NavigationPanel :navigation="navigation" />
				</DrawerContent>
			</Drawer>
			<BrandLink :brand="navigation.brand" />
		</header>
		<div class="sidebar"><NavigationPanel :navigation="navigation" /></div>
		<main>
			<div class="content"><slot /></div>
		</main>
	</div>
</template>

<style scoped>
.layout {
	display: flex;
	flex-direction: column;
	min-block-size: 100dvh;
	background: var(--bg);
	color: var(--fg);
}

header {
	position: sticky;
	inset-block-start: 0;
	z-index: 30;
	display: flex;
	align-items: center;
	gap: 0.5rem;
	block-size: 3.5rem;
	padding-inline: 0.5rem;
	border-block-end: 1px solid var(--border);
	background: var(--navbar);
}

.sidebar {
	display: none;
}

main {
	flex: 1;
	min-inline-size: 0;
	/** The header of the editor spans the same padding, see `AdminLayout` of the package. */
	padding: 2rem 1rem;
}

.content {
	max-inline-size: 64rem;
	margin-inline: auto;
}

/** The editor, with fields at the side. */
.content:has([data-entry-layout="side"]) {
	max-inline-size: 80rem;
}

@media (width >= 40rem) {
	main {
		padding-inline: 1.5rem;
	}
}

@media (width >= 48rem) {
	.layout {
		flex-direction: row;
	}

	header {
		display: none;
	}

	.sidebar {
		position: sticky;
		inset-block-start: 0;
		display: flex;
		flex-shrink: 0;
		inline-size: 17rem;
		block-size: 100dvh;
		border-inline-end: 1px solid var(--sidebar-border);
		background: var(--sidebar);
	}
}

@media (width >= 64rem) {
	main {
		padding-inline: 2.5rem;
	}
}
</style>

<!-- Not scoped, since the drawer is not rendered inside of the layout. -->
<style>
.admin-drawer-trigger.admin-drawer-trigger {
	display: grid;
	place-items: center;
	inline-size: 2.25rem;
	block-size: 2.25rem;
	padding: 0;
	border: 0;
	border-radius: var(--radius);
	background: transparent;
	cursor: pointer;
}

.admin-drawer-trigger:hover {
	background: var(--muted);
}

.admin-drawer-trigger:focus-visible {
	outline: 2px solid var(--ring);
}

.admin-drawer-trigger svg {
	inline-size: 1.25rem;
	block-size: 1.25rem;
}

.admin-drawer-backdrop {
	background: rgb(0 0 0 / 0.3);
}

.admin-drawer.admin-drawer {
	display: flex;
	flex-direction: column;
	inline-size: min(18rem, 85vw);
	block-size: 100dvh;
	max-block-size: none;
	margin: 0;
	padding: 0;
	border: 0;
	border-inline-end: 1px solid var(--sidebar-border);
	border-radius: 0;
	background: var(--sidebar);
	outline: none;
}

.admin-drawer-title {
	position: absolute;
	overflow: hidden;
	inline-size: 1px;
	block-size: 1px;
	clip-path: inset(50%);
	white-space: nowrap;
}
</style>
