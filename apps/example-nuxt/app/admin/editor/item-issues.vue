<script setup lang="ts">
import { getIssueMessage } from "@acdh-oeaw/cms/admin/messages";
import { type Path, toDotPath } from "@acdh-oeaw/cms/editor";

import { useForm } from "./use-entry-editor.ts";

/** The errors of a group itself, rather than of the fields in it. */
const props = defineProps<{ path: Path }>();

const { issues } = useForm();
const message = computed(() =>
	(issues.value.get(toDotPath(props.path)) ?? []).map(getIssueMessage).join(" "),
);
</script>

<template>
	<p v-if="message !== ''" class="error">{{ message }}</p>
</template>

<style scoped>
.error {
	color: var(--danger-subtle-fg);
	font-size: 0.875rem;
}
</style>
