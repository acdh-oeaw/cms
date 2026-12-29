<script setup lang="ts">
import { reviewLabels } from "@acdh-oeaw/cms/admin/messages";
import type { ReviewSummary } from "@acdh-oeaw/cms/editor";

import StatusBadge from "./status-badge.vue";

defineProps<{ status: ReviewSummary["status"] }>();

const intents = {
	approved: "success",
	"changes-requested": "warning",
	requested: "info",
} as const;
</script>

<template>
	<StatusBadge :intent="intents[status]">{{ reviewLabels[status] }}</StatusBadge>
</template>
