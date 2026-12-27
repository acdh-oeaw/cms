<script setup lang="ts">
defineProps<{ tone: "info" | "warning"; text: string }>();
</script>

<template>
	<aside>
		<strong>{{ tone === "warning" ? "Important" : "Note" }}:</strong> {{ text }}
	</aside>
</template>
