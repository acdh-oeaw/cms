<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button";

/** A link which looks like a button. All links in the admin ui load the page anew. */
defineOptions({ inheritAttrs: false });
defineProps<{ href: string; variant?: "solid" }>();
</script>

<template>
	<Button :data-variant="variant">
		<template #render="{ props }">
			<a v-bind="{ ...props, ...$attrs }" :href="href"><slot /></a>
		</template>
	</Button>
</template>
