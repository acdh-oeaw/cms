<script setup lang="ts">
import type { AdminNavigation } from "./types.ts";
import {
	ChartColumn,
	FileText,
	Image,
	LayoutDashboard,
	Link,
	type LucideIcon,
	PanelsTopLeft,
} from "@lucide/vue";

type IconName = AdminNavigation["sections"][number]["items"][number]["icon"];

defineProps<{ name: IconName }>();

const icons: Readonly<Record<IconName, LucideIcon>> = {
	dashboard: LayoutDashboard,
	analytics: ChartColumn,
	collection: FileText,
	link: Link,
	media: Image,
	singleton: PanelsTopLeft,
};
</script>

<template>
	<component :is="icons[name]" aria-hidden="true" />
</template>
