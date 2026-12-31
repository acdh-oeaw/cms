<script setup lang="ts">
import { computed, provide } from "vue";
import type { Path, TextLanguage } from "../../../editor/public.ts";
import type { Fields } from "../../../schema/public.ts";

import FieldControl from "./field-control.vue";
import TranslatedField from "./translated-field.vue";
import { textLanguageKey } from "./use-entry-editor.ts";

/** A group of fields, e.g. of a collection, or an object. */
const props = defineProps<{
	fields: Fields;
	path: Path;
	/** For translated fields. Also applies to the ones in objects. */
	language?: TextLanguage;
}>();
defineSlots<{
	/** Shown after each field. */
	after?: (props: { field: string }) => unknown;
}>();

if (props.language != null) {
	provide(
		textLanguageKey,
		computed(() => props.language),
	);
}

/** Paths stay the same objects, so that not every field renders again on every keystroke. */
const items = computed(() =>
	Object.entries(props.fields).map(([name, field]) => {
		return { name, field, path: [...props.path, name] };
	}),
);
</script>

<template>
	<div class="fields">
		<template v-for="item in items" :key="item.name">
			<component
				:is="language != null ? TranslatedField : FieldControl"
				:field="item.field"
				:path="item.path"
			/>
			<slot name="after" :field="item.name" />
		</template>
	</div>
</template>

<style scoped>
.fields {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
}
</style>
