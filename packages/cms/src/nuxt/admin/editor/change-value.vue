<script setup lang="ts">
import { computed } from "vue";
import { changeLabels, getUnchangedMessage } from "../../../admin/shared/messages.ts";
import {
	type Change,
	type DiffPart,
	diffItems,
	diffRichText,
	diffText,
	getSectionSummary,
} from "../../../editor/public.ts";
import { type BlocksField, type RichTextDocument, isEqual } from "../../../schema/public.ts";

import FieldValue from "./field-value.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

const props = defineProps<{ change: Change }>();

const { state } = useEntryEditor();

const words = computed(() => {
	const { type, field, before, after } = props.change;

	return type === "changed" && (field.kind === "text" || field.kind === "textarea")
		? diffText(String(before), String(after))
		: undefined;
});

/** Sections in their new order. */
const moved = computed(() => {
	const { type, field, after } = props.change;

	if (type !== "moved") {
		return undefined;
	}

	const { referenceOptions, locale } = state.value;

	return (after as Array<{ id: string; type: string; data: unknown }>).flatMap((section) => {
		const block = (field as BlocksField).blocks[section.type];

		return block != null
			? [
					{
						id: section.id,
						label: block.label,
						summary: getSectionSummary(block, section.data, referenceOptions, locale),
					},
				]
			: [];
	});
});

/** What was removed, and added. For lists, and rich text, without what is the same. */
const parts = computed(
	(): Array<{ type: DiffPart<unknown>["type"]; count: number; value: unknown }> => {
		const { type, field, before, after } = props.change;

		if (type === "added") {
			return [{ type, count: 1, value: after }];
		}

		if (type === "removed") {
			return [{ type, count: 1, value: before }];
		}

		if (field.kind === "richText") {
			return diffRichText(
				before as RichTextDocument,
				after as RichTextDocument,
				state.value.referenceOptions,
			).map(({ type, items }) => {
				return { type, count: items.length, value: { type: "doc", content: items } };
			});
		}

		if (field.kind === "array") {
			return diffItems(before as Array<unknown>, after as Array<unknown>, isEqual).map(
				({ type, items }) => {
					return { type, count: items.length, value: items };
				},
			);
		}

		return [
			{ type: "removed", count: 1, value: before },
			{ type: "added", count: 1, value: after },
		];
	},
);

const tags = { added: "ins", removed: "del", same: "span" } as const;
</script>

<template>
	<p v-if="words != null" class="words">
		<component
			:is="tags[type]"
			v-for="({ type, text }, index) in words"
			:key="index"
			v-text="text"
		/>
	</p>
	<ol v-else-if="moved != null">
		<li v-for="{ id, label, summary } in moved" :key="id">
			{{ label }} <span class="muted">{{ summary }}</span>
		</li>
	</ol>
	<div v-else class="parts">
		<template v-for="({ type, count, value }, index) in parts" :key="index">
			<p v-if="type === 'same'" class="unchanged">
				{{ getUnchangedMessage(change.field, count) }}
			</p>
			<component :is="tags[type]" v-else>
				<span class="cms:sr-only">{{ changeLabels[type] }}: </span>
				<FieldValue :field="change.field" :value="value" />
			</component>
		</template>
	</div>
</template>

<style scoped>
ins {
	background: var(--success-subtle);
	color: var(--success-subtle-fg);
}

del {
	background: var(--danger-subtle);
	color: var(--danger-subtle-fg);
}

.words {
	padding-inline: 0.75rem;
	overflow-wrap: break-word;
	white-space: pre-line;
}

.words :is(ins, del) {
	border-radius: 0.125rem;
}

.parts {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

.parts > :is(ins, del) {
	display: block;
	padding: 0.375rem 0.75rem;
	border-radius: calc(var(--radius) * 0.8);
	text-decoration: none;
}

.unchanged {
	padding-inline: 0.75rem;
	color: var(--muted-fg);
	font-size: 0.75rem;
}

ol {
	padding-inline-start: 2rem;
	list-style: decimal;
}

.muted {
	color: var(--muted-fg);
}
</style>
