<script setup lang="ts">
import {
	getTextStyleLabel,
	richTextActionLabels,
	tableActionLabels,
} from "../../../admin/shared/messages.ts";
import {
	type RichTextAction,
	type RichTextToolbarState,
	type TableAction,
	type TextStyle,
	getRichTextToolbar,
	getRichTextToolbarState,
	getTableActions,
	insertBlock,
	runRichTextAction,
	runTableAction,
	setTextStyle,
} from "../../../editor/public.ts";
import type { RichTextField } from "../../../schema/public.ts";
import {
	Bold,
	ChevronDown,
	Code,
	Italic,
	List,
	ListOrdered,
	Minus,
	Plus,
	Quote,
	Redo2,
	SquareCode,
	Strikethrough,
	Subscript,
	Superscript,
	Table,
	Underline,
	Undo2,
} from "@lucide/vue";
import type { Editor } from "@tiptap/core";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/vue/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/vue/select";
import { Toggle } from "@ui-sdk/vue/toggle";
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "@ui-sdk/vue/toolbar";
import { type Component, onBeforeUnmount, shallowRef } from "vue";

import IconTooltip from "./icon-tooltip.vue";
import LinkButton from "./link-button.vue";

const props = defineProps<{ editor: Editor; field: RichTextField }>();

const icons: Readonly<Record<RichTextAction, Component>> = {
	bold: Bold,
	italic: Italic,
	underline: Underline,
	strike: Strikethrough,
	code: Code,
	subscript: Subscript,
	superscript: Superscript,
	bulletList: List,
	orderedList: ListOrdered,
	blockquote: Quote,
	codeBlock: SquareCode,
	horizontalRule: Minus,
	undo: Undo2,
	redo: Redo2,
};

/** Neither the editor, nor the field change. */
const { editor, field } = props;
const toolbar = getRichTextToolbar(field);
const state = shallowRef<RichTextToolbarState>(getRichTextToolbarState(editor, field));

function onTransaction(): void {
	state.value = getRichTextToolbarState(editor, field);
}

editor.on("transaction", onTransaction);
onBeforeUnmount(() => {
	editor.off("transaction", onTransaction);
});

const styles = toolbar.textStyles.map((style) => {
	return { value: style, label: getTextStyleLabel(style) };
});
</script>

<template>
	<Toolbar :aria-label="`${field.label} formatting`">
		<Select
			v-if="styles.length > 0"
			:items="styles"
			:value="state.textStyle"
			:disabled="state.isInTable"
			@value-change="(style) => setTextStyle(editor, style as TextStyle)"
		>
			<ToolbarButton>
				<template #render="{ props: button }">
					<SelectTrigger v-bind="button" aria-label="Text style" class="text-style">
						<SelectValue />
						<ChevronDown aria-hidden="true" />
					</SelectTrigger>
				</template>
			</ToolbarButton>
			<SelectContent final-focus="none">
				<SelectItem v-for="style in styles" :key="style.value" :value="style.value">
					{{ style.label }}
				</SelectItem>
			</SelectContent>
		</Select>
		<ToolbarGroup v-if="toolbar.marks.length > 0 || toolbar.hasLinks" aria-label="Text formatting">
			<IconTooltip
				v-for="action in toolbar.marks"
				:key="action"
				v-slot="{ trigger }"
				:label="richTextActionLabels[action]"
			>
				<Toggle
					v-bind="trigger"
					:aria-label="richTextActionLabels[action]"
					:pressed="state.active[action] === true"
					:disabled="state.disabled[action] === true"
					@pressed-change="runRichTextAction(editor, action)"
				>
					<component :is="icons[action]" aria-hidden="true" />
				</Toggle>
			</IconTooltip>
			<LinkButton
				v-if="toolbar.hasLinks"
				:editor="editor"
				:link-collections="field.linkCollections"
				:is-active="state.isLink"
			/>
		</ToolbarGroup>
		<ToolbarSeparator v-if="toolbar.hasHistory" />
		<ToolbarGroup
			v-if="toolbar.nodes.length > 0 || toolbar.hasTables || state.blocks.length > 0"
			aria-label="Blocks"
		>
			<IconTooltip
				v-for="action in toolbar.nodes"
				:key="action"
				v-slot="{ trigger }"
				:label="richTextActionLabels[action]"
			>
				<ToolbarButton
					v-if="action === 'horizontalRule'"
					v-bind="trigger"
					:aria-label="richTextActionLabels[action]"
					:disabled="state.disabled[action] === true"
					@click="runRichTextAction(editor, action)"
				>
					<component :is="icons[action]" aria-hidden="true" />
				</ToolbarButton>
				<Toggle
					v-else
					v-bind="trigger"
					:aria-label="richTextActionLabels[action]"
					:pressed="state.active[action] === true"
					:disabled="state.disabled[action] === true"
					@pressed-change="runRichTextAction(editor, action)"
				>
					<component :is="icons[action]" aria-hidden="true" />
				</Toggle>
			</IconTooltip>
			<Menu
				v-if="toolbar.hasTables"
				@action="(action) => runTableAction(editor, action as TableAction)"
			>
				<IconTooltip v-slot="{ trigger }" label="Table">
					<ToolbarButton v-bind="trigger">
						<template #render="{ props: button }">
							<MenuTrigger
								v-bind="button"
								aria-label="Table"
								:data-pressed="state.isInTable ? '' : undefined"
							>
								<Table aria-hidden="true" />
								<ChevronDown aria-hidden="true" />
							</MenuTrigger>
						</template>
					</ToolbarButton>
				</IconTooltip>
				<MenuContent align="start" final-focus="none">
					<MenuItem
						v-for="action in getTableActions(state.isInTable)"
						:key="action"
						:value="action"
					>
						{{ tableActionLabels[action] }}
					</MenuItem>
				</MenuContent>
			</Menu>
			<Menu
				v-if="state.blocks.length > 0"
				@action="(name) => insertBlock(editor, field, String(name))"
			>
				<ToolbarButton>
					<template #render="{ props: button }">
						<MenuTrigger v-bind="button">
							<Plus aria-hidden="true" />
							Insert
							<ChevronDown aria-hidden="true" />
						</MenuTrigger>
					</template>
				</ToolbarButton>
				<MenuContent align="start" final-focus="none">
					<MenuItem v-for="block in state.blocks" :key="block.name" :value="block.name">
						{{ block.label }}
					</MenuItem>
				</MenuContent>
			</Menu>
		</ToolbarGroup>
		<!-- With the keyboard only in compact fields, like in a text input. -->
		<template v-if="toolbar.hasHistory">
			<ToolbarSeparator />
			<ToolbarGroup aria-label="History">
				<IconTooltip
					v-for="action in ['undo', 'redo'] as const"
					:key="action"
					v-slot="{ trigger }"
					:label="richTextActionLabels[action]"
				>
					<ToolbarButton
						v-bind="trigger"
						:aria-label="richTextActionLabels[action]"
						:disabled="state.disabled[action] === true"
						@click="runRichTextAction(editor, action)"
					>
						<component :is="icons[action]" aria-hidden="true" />
					</ToolbarButton>
				</IconTooltip>
			</ToolbarGroup>
		</template>
	</Toolbar>
</template>

<style scoped>
.text-style {
	inline-size: 9rem;
}
</style>
