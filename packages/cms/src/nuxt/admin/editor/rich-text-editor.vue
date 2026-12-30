<script setup lang="ts">
import { inject, onBeforeUnmount, shallowRef, toRaw, useId, watch } from "vue";
import {
	createRichTextExtensions,
	getRichTextValue,
	isCompactField,
	setRichTextValue,
} from "../../../editor/public.ts";
import type { RichTextField } from "../../../schema/public.ts";
import type { JSONContent } from "@tiptap/core";
import { Editor, EditorContent, VueNodeViewRenderer } from "@tiptap/vue-3";

import BlockView from "./block-view.vue";
import InlineBlockView from "./inline-block-view.vue";
import RichTextToolbar from "./rich-text-toolbar.vue";
import { textLanguageKey } from "./use-entry-editor.ts";

const props = defineProps<{ field: RichTextField; value: unknown; error: string }>();
const emit = defineEmits<{ change: [value: unknown] }>();

const language = inject(textLanguageKey, undefined);
const id = useId();
const labelId = `${id}-label`;
const descriptionId = `${id}-description`;
const errorId = `${id}-error`;

const isCompact = isCompactField(props.field);
const hasCompactToolbar =
	isCompact && (props.field.marks.length > 0 || Object.keys(props.field.inlineBlocks).length > 0);

/** The typography is the one of the default admin ui, whose stylesheet is on all pages. */
function getAttributes(): Record<string, string> {
	const describedBy = [
		...(props.field.description != null ? [descriptionId] : []),
		...(props.error !== "" ? [errorId] : []),
	];

	return {
		"aria-labelledby": labelId,
		...(describedBy.length > 0 ? { "aria-describedby": describedBy.join(" ") } : {}),
		...(props.error !== "" ? { "aria-invalid": "true" } : {}),
		...language?.value,
		class: `cms:prose cms:max-w-none text ${isCompact ? "compact" : ""}`,
	};
}

/** The value last read from, or reported by, the editor, which owns the document. */
let currentValue = toRaw(props.value);

const editor = new Editor({
	extensions: createRichTextExtensions(props.field, {
		block: VueNodeViewRenderer(BlockView),
		inlineBlock: VueNodeViewRenderer(InlineBlockView),
	}),
	content: currentValue as JSONContent,
	editorProps: { attributes: getAttributes() },
	onUpdate({ editor }) {
		currentValue = getRichTextValue(editor, props.field);
		emit("change", currentValue);
	},
});

watch(
	() => toRaw(props.value),
	(value) => {
		if (value !== currentValue) {
			currentValue = value;
			setRichTextValue(editor, value);
		}
	},
);

watch([() => props.error, () => language?.value], () => {
	editor.setOptions({ editorProps: { attributes: getAttributes() } });
});

onBeforeUnmount(() => {
	editor.destroy();
});

/** The toolbar of a compact field is added on first use, and then only hidden, since its popovers are anchored to it. */
const toolbar = shallowRef<"hidden" | "none" | "visible">("none");

function onFocusOut(event: FocusEvent): void {
	const container = event.currentTarget as HTMLElement;
	/** Popovers, and menus are not in it. */
	const isInPopup = container.querySelector("[role=toolbar] [aria-expanded=true]") != null;

	if (
		toolbar.value === "visible" &&
		!isInPopup &&
		!container.contains(event.relatedTarget as Node)
	) {
		toolbar.value = "hidden";
	}
}
</script>

<template>
	<div
		class="rich-text"
		@focusin="toolbar = hasCompactToolbar ? 'visible' : 'none'"
		@focusout="onFocusOut"
	>
		<div>
			<span :id="labelId" class="label">
				{{ field.label }}
				<span v-if="field.optional === true" class="muted">(optional)</span>
			</span>
			<p v-if="field.description != null" :id="descriptionId" class="muted">
				{{ field.description }}
			</p>
		</div>
		<!-- Next to the label, so that nothing moves when it is shown. -->
		<div
			v-if="hasCompactToolbar && toolbar !== 'none'"
			class="compact-toolbar"
			:data-hidden="toolbar === 'hidden'"
		>
			<RichTextToolbar :editor="editor" :field="field" />
		</div>
		<div class="box" :data-invalid="error !== ''">
			<RichTextToolbar v-if="!isCompact" :editor="editor" :field="field" class="toolbar" />
			<EditorContent :editor="editor" />
		</div>
		<p v-if="error !== ''" :id="errorId" class="error">{{ error }}</p>
	</div>
</template>

<style scoped>
.rich-text {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	font-size: 0.875rem;
}

.label {
	font-weight: 500;
}

.muted {
	color: var(--muted-fg);
	font-weight: 400;
}

.error {
	color: var(--danger-subtle-fg);
}

.box {
	overflow: clip;
	border: 1px solid var(--input);
	border-radius: var(--radius);
	background: var(--bg);
}

.box[data-invalid="true"] {
	border-color: var(--danger-subtle-fg);
}

.box:has(> div > :deep(.ProseMirror-focused)) {
	border-color: var(--ring);
	outline: 1px solid var(--ring);
}

/** Stays below the header of the entry, and on narrow viewports the one of the layout. */
.toolbar {
	position: sticky;
	inset-block-start: calc(3.5rem + var(--entry-header-block-size, 0px));
	z-index: 10;
	display: flex;
	inline-size: 100%;
	border-width: 0 0 1px;
	border-radius: 0;
	background: var(--muted);
}

@media (width >= 48rem) {
	.toolbar {
		inset-block-start: var(--entry-header-block-size, 0px);
	}
}

.compact-toolbar {
	position: absolute;
	inset-block-start: -0.75rem;
	inset-inline-end: var(--field-toolbar-inset, 0);
	z-index: 10;
}

.compact-toolbar[data-hidden="true"] {
	visibility: hidden;
}

.box :deep(.text) {
	min-block-size: 12rem;
	padding: 0.75rem 1rem;
	outline: none;
}

.box :deep(.text.compact) {
	min-block-size: 0;
	padding: 0.375rem 0.75rem;
	font-size: 0.875rem;
	line-height: 1.5rem;
}
</style>
