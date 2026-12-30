<script setup lang="ts">
import { getBlockIssues, getIn, setBlockValue } from "../../../editor/public.ts";
import type { Block } from "../../../schema/public.ts";

import FieldsControl from "./fields-control.vue";
import { provideForm } from "./use-entry-editor.ts";

/** The fields of a block in rich text, which is a form of its own. */
const props = defineProps<{ block: Block; attributes: Record<string, unknown> }>();
const emit = defineEmits<{ change: [attributes: Record<string, unknown>] }>();

provideForm({
	getValue: (path) => getIn(props.attributes, path),
	setValue(path, value) {
		emit("change", setBlockValue(props.block, props.attributes, path, value));
	},
	getIssues: () => getBlockIssues(props.block, props.attributes),
});

const path: Array<string> = [];
</script>

<template>
	<FieldsControl :fields="block.fields" :path="path" />
</template>
