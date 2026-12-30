<script setup lang="ts">
import { reviewLabels } from "../../admin/shared/messages.ts";
import type { ReviewSummary } from "../../editor/public.ts";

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
