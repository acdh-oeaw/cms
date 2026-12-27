<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button";

defineProps<{ label: string; href: string }>();
</script>

<template>
	<Button>
		<template #render="{ props }">
			<a v-bind="props" :href="href" :type="undefined">{{ label }}</a>
		</template>
	</Button>
</template>
