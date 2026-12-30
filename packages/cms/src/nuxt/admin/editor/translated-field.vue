<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { getConfirmationMessage, getCopyFieldLabel } from "../../../admin/shared/messages.ts";
import {
	type Path,
	type TranslationSource,
	getTextLanguage,
	getTranslationPath,
	getTranslationSources,
	isEmptyValue,
	toDotPath,
} from "../../../editor/public.ts";
import type { Field } from "../../../schema/public.ts";
import { ChevronDown, Copy, Globe } from "@lucide/vue";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/vue/menu";

import { config } from "virtual:acdh-cms/config";
import ConfirmDialog from "./confirm-dialog.vue";
import FieldControl from "./field-control.vue";
import FieldValue from "./field-value.vue";
import { useEntryEditor } from "./use-entry-editor.ts";

/** Tells the language of a field, copies its value from another one, and shows the one to compare with next to it. */
const props = defineProps<{ field: Field; path: Path }>();

const { state, actions } = useEntryEditor();

const { locales } = config;
const label = computed(() => locales[props.path.at(-2) as string]!.label);
const sources = computed(() =>
	getTranslationSources(
		{ field: props.field, path: props.path, getValue: state.value.getValue },
		locales,
	),
);

/** Fields are created anew with a copy, since some keep what is being entered. */
const copies = computed(() => state.value.copies[toDotPath(props.path)] ?? 0);

const original = computed(() => {
	const { compareLocale, getValue } = state.value;

	if (compareLocale == null) {
		return undefined;
	}

	const options = locales[compareLocale]!;
	const value = getValue(getTranslationPath(props.path, compareLocale));
	const isEmpty = isEmptyValue(props.field, value);

	return {
		label: options.label,
		value,
		isEmpty,
		language: isEmpty ? undefined : getTextLanguage(compareLocale, options),
	};
});

const isConfirming = shallowRef(false);
/** Kept while the dialog closes. */
const source = shallowRef<TranslationSource>();
const confirmation = computed(() =>
	getConfirmationMessage(
		{ type: "copy-field", label: props.field.label, from: source.value?.label ?? "" },
		{ ...actions, ...state.value },
		locales,
	),
);

function copy(): void {
	actions.copyField(props.path, source.value!.path);
}

function onAction(id: string): void {
	source.value = sources.value.find((item) => item.id === id);

	if (isEmptyValue(props.field, state.value.getValue(props.path))) {
		copy();
	} else {
		isConfirming.value = true;
	}
}
</script>

<template>
	<div class="translated" :data-comparing="original != null">
		<div class="field">
			<FieldControl :key="copies" :field="field" :path="path" />
			<div class="language">
				<Menu v-if="sources.length > 0" @action="onAction">
					<MenuTrigger class="trigger" :aria-label="getCopyFieldLabel(field, label)">
						<Globe aria-hidden="true" />
						<span>{{ label }}</span>
						<ChevronDown aria-hidden="true" />
					</MenuTrigger>
					<MenuContent align="end">
						<MenuItem v-for="item in sources" :key="item.id" :value="item.id">
							<Copy aria-hidden="true" />
							Copy from {{ item.label }}
						</MenuItem>
					</MenuContent>
				</Menu>
				<span v-else class="trigger">
					<Globe aria-hidden="true" />
					<span>{{ label }}</span>
				</span>
			</div>
		</div>
		<div
			v-if="original != null"
			role="group"
			:aria-label="`${field.label} in ${original.label}`"
			class="original"
		>
			<span aria-hidden="true">{{ original.label }}</span>
			<div class="original-value" v-bind="original.language">
				<span v-if="original.isEmpty" class="empty">Empty</span>
				<FieldValue v-else :field="field" :value="original.value" />
			</div>
		</div>
		<ConfirmDialog
			v-model:open="isConfirming"
			v-bind="confirmation"
			:is-destructive="true"
			@confirm="copy"
		/>
	</div>
</template>

<style scoped>
.translated {
	--language-size: 8rem;

	display: grid;
	gap: 0.75rem 1.5rem;
}

@media (width >= 80rem) {
	.translated[data-comparing="true"] {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	}
}

.field {
	/** The toolbar of short rich text is in the same line. */
	--field-toolbar-inset: calc(var(--language-size) + 0.25rem);

	position: relative;
	min-inline-size: 0;
}

.language {
	position: absolute;
	inset-block-start: -0.25rem;
	inset-inline-end: 0;
	display: flex;
	justify-content: end;
	max-inline-size: var(--language-size);
}

.trigger {
	display: inline-flex;
	align-items: center;
	gap: 0.375rem;
	min-inline-size: 0;
	min-block-size: 0;
	block-size: 1.75rem;
	padding-inline: 0.5rem;
	border-color: transparent;
	background: none;
	color: var(--muted-fg);
	font-size: 0.75rem;
	font-weight: 400;
}

button.trigger:hover {
	background: var(--secondary);
	color: var(--fg);
}

.trigger svg {
	flex-shrink: 0;
	inline-size: 0.75rem;
	block-size: 0.75rem;
}

.trigger span {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.original {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	min-inline-size: 0;
	font-size: 0.875rem;
}

.original > span,
.empty {
	color: var(--muted-fg);
}

.original-value {
	padding: 0.375rem 0.75rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--muted);
	line-height: 1.5rem;
}
</style>
