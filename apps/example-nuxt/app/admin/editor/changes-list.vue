<script setup lang="ts">
import { changeLabels } from "@acdh-oeaw/cms/admin/messages";
import { type Change, getTextLanguage } from "@acdh-oeaw/cms/editor";

import { config } from "../../../shared/cms/config.ts";
import StatusBadge from "../status-badge.vue";
import ChangeValue from "./change-value.vue";

/** What changed in an entry. */
const props = defineProps<{ changes: ReadonlyArray<Change> }>();

const intents = { added: "success", changed: "info", moved: undefined, removed: "danger" } as const;

const items = computed(() =>
	props.changes.map((change) => {
		const { locale } = change;
		const options =
			locale != null ? config.locales[locale as keyof typeof config.locales] : undefined;

		return {
			change,
			localeLabel: options?.label,
			language: options != null ? getTextLanguage(locale!, options) : undefined,
		};
	}),
);
</script>

<template>
	<p v-if="changes.length === 0" class="empty">Nothing changed.</p>
	<ul v-else class="changes">
		<li v-for="{ change, localeLabel, language } in items" :key="change.path">
			<div class="label">
				<span>{{ change.labels.join(" › ") }}</span>
				<StatusBadge v-if="localeLabel != null">{{ localeLabel }}</StatusBadge>
				<StatusBadge :intent="intents[change.type]">{{ changeLabels[change.type] }}</StatusBadge>
			</div>
			<div v-bind="language"><ChangeValue :change="change" /></div>
		</li>
	</ul>
</template>

<style scoped>
.empty {
	color: var(--muted-fg);
}

.changes {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
}

li {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	min-inline-size: 0;
}

.label {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	font-weight: 500;
}
</style>
