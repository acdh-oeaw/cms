<script setup lang="ts">
defineProps<{ image: string }>();
</script>

<template>
	<figure><CmsImage :id="image" /></figure>
</template>
