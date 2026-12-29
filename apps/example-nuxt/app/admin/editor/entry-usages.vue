<script setup lang="ts">
import { getEntryUrl } from "@acdh-oeaw/cms/admin/entry-list";
import { getUsagesMessage } from "@acdh-oeaw/cms/admin/messages";
import { type EditorTarget, createEntryClient } from "@acdh-oeaw/cms/editor";

import StatusBadge from "../status-badge.vue";

type UsagesResult = Awaited<ReturnType<ReturnType<typeof createEntryClient>["loadUsages"]>>;
type Usages = Extract<UsagesResult, { ok: true }>["data"]["usages"];

/** Warns about other entries which use the entry, before it is deleted. Only loaded then, since it reads many entries. */
const props = defineProps<{ target: EditorTarget }>();

const usages = shallowRef<Usages | "error">();
const controller = new AbortController();

onMounted(async () => {
	try {
		const result = await createEntryClient(props.target).loadUsages(controller.signal);
		usages.value = result.ok ? result.data.usages : "error";
	} catch {
		usages.value = "error";
	}
});

onBeforeUnmount(() => {
	controller.abort();
});
</script>

<template>
	<div aria-live="polite" class="usages">
		<p v-if="usages == null">Checking whether other entries use it…</p>
		<p v-else-if="usages === 'error'">Could not check whether other entries use it.</p>
		<template v-else>
			<p :class="{ warning: usages.length > 0 }">{{ getUsagesMessage(usages.length) }}</p>
			<ul v-if="usages.length > 0" role="list">
				<li v-for="usage in usages" :key="getEntryUrl(usage.target)">
					<!-- Leaving the page would lose changes. -->
					<a :href="getEntryUrl(usage.target)" target="_blank">{{ usage.label }}</a>
					<StatusBadge v-if="usage.isDraft">Draft</StatusBadge>
				</li>
			</ul>
		</template>
	</div>
</template>

<style scoped>
.usages {
	margin-block-start: 0.75rem;
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.warning {
	color: var(--danger-subtle-fg);
}

a {
	text-decoration: underline;
}
</style>
