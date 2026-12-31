<script setup lang="ts">
import type { Path } from "../../../editor/public.ts";
import type { Block, TranslatedBlock } from "../../../schema/public.ts";

import { useBlockFormOf } from "./use-block.ts";
import { useForm } from "./use-entry-editor.ts";

/** Provides the form of a section to what is in it. */
const props = defineProps<{ block: Block | TranslatedBlock; path: Path }>();

useBlockFormOf(useForm(), {
	block: () => props.block,
	path: () => [...props.path, "data"],
});
</script>

<template>
	<slot />
</template>
