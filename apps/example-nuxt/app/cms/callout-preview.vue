<script setup lang="ts">
import { useBlockForm } from "@acdh-oeaw/cms/nuxt/block-editor";

import type { callout } from "../../shared/cms/config.ts";

const { value } = useBlockForm<typeof callout>();
</script>

<template>
	<strong>{{ value.tone === "warning" ? "Important" : "Note" }}:</strong> {{ value.text }}
</template>
