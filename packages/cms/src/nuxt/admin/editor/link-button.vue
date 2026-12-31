<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { getLinkErrorMessage } from "../../../admin/shared/messages.ts";
import {
	type LinkDraft,
	type LinkError,
	applyLink,
	getLinkDraft,
	hasHeadings,
	removeLink,
} from "../../../editor/public.ts";
import { ChevronDown, Link } from "@lucide/vue";
import type { Editor } from "@tiptap/core";
import { Button } from "@ui-sdk/vue/button";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
} from "@ui-sdk/vue/combobox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/vue/field";
import { Input } from "@ui-sdk/vue/input";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/vue/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/vue/select";
import { ToolbarButton } from "@ui-sdk/vue/toolbar";

import IconTooltip from "./icon-tooltip.vue";
import { config } from "virtual:acdh-cms/config";
import { useEntryEditor } from "./use-entry-editor.ts";

/** Adds, changes, and removes the link of the selected text. */
const props = defineProps<{
	editor: Editor;
	linkCollections: ReadonlyArray<string>;
	isActive: boolean;
}>();

const { state } = useEntryEditor();

/** Not in the form of the entry, which it would submit. */
const container = document.body;
const isOpen = shallowRef(false);
const draft = shallowRef<LinkDraft>(getLinkDraft(props.editor));
const error = shallowRef<LinkError>();
const message = computed(() => (error.value != null ? getLinkErrorMessage(error.value) : ""));

/** Cannot clash with the name of a collection. */
const urlOption = "\u0000url";
const targets = computed(() => [
	{ value: urlOption, label: "Url" },
	...props.linkCollections.map((name) => {
		const collection = config.collections[name];

		return { value: name, label: collection?.label ?? name };
	}),
]);

const options = computed(() => state.value.referenceOptions[draft.value.collection ?? ""] ?? []);
const entries = computed(() =>
	options.value.map(({ id, label }) => {
		return { value: id, label };
	}),
);

function onOpenChange(open: boolean): void {
	if (open) {
		draft.value = getLinkDraft(props.editor);
		error.value = undefined;
	}
}

function update(changes: Partial<LinkDraft>): void {
	draft.value = { ...draft.value, ...changes };
}

function setTarget(target: string | null): void {
	/** The url is kept, in case it was only changed by mistake. */
	update({
		collection: target != null && target !== urlOption ? target : undefined,
		entryId: undefined,
		hash: "",
	});
	error.value = undefined;
}

function apply(): void {
	error.value = applyLink(props.editor, draft.value, options.value);
	isOpen.value = error.value != null;
}

function remove(): void {
	removeLink(props.editor);
	isOpen.value = false;
}
</script>

<template>
	<Popover v-model:open="isOpen" :container="container" @open-change="onOpenChange">
		<IconTooltip v-slot="{ trigger }" label="Link">
			<ToolbarButton v-bind="trigger">
				<template #render="{ props: button }">
					<PopoverTrigger
						v-bind="button"
						aria-label="Link"
						:data-pressed="isActive ? '' : undefined"
					>
						<Link aria-hidden="true" />
					</PopoverTrigger>
				</template>
			</ToolbarButton>
		</IconTooltip>
		<PopoverContent align="start" aria-label="Link" initial-focus="input" final-focus="none">
			<form class="popover-form" novalidate @submit.prevent="apply">
				<Field v-if="linkCollections.length > 0">
					<FieldLabel>Link to</FieldLabel>
					<Select :items="targets" :value="draft.collection ?? urlOption" @value-change="setTarget">
						<SelectTrigger>
							<SelectValue />
							<ChevronDown aria-hidden="true" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem v-for="target in targets" :key="target.value" :value="target.value">
								{{ target.label }}
							</SelectItem>
						</SelectContent>
					</Select>
				</Field>
				<Field v-if="draft.collection == null" :invalid="error?.field === 'href'">
					<FieldLabel>Url</FieldLabel>
					<Input
						placeholder="https://"
						:value="draft.href"
						@value-change="(href) => update({ href })"
					/>
					<FieldError v-if="error?.field === 'href'" match>{{ message }}</FieldError>
				</Field>
				<template v-else>
					<Field :key="draft.collection" :invalid="error?.field === 'entry'">
						<FieldLabel>Entry</FieldLabel>
						<Combobox
							:items="entries"
							:value="draft.entryId ?? null"
							@value-change="(id) => update({ entryId: id ?? undefined })"
						>
							<ComboboxInput placeholder="Search…" />
							<ComboboxContent>
								<ComboboxEmpty>Nothing found.</ComboboxEmpty>
								<ComboboxList v-slot="{ state: list }">
									<ComboboxItem
										v-for="item in list.items as typeof entries"
										:key="item.value"
										:value="item.value"
									>
										{{ item.label }}
									</ComboboxItem>
								</ComboboxList>
							</ComboboxContent>
						</Combobox>
						<FieldError v-if="error?.field === 'entry'" match>{{ message }}</FieldError>
					</Field>
					<Field v-if="hasHeadings(draft.collection)" :invalid="error?.field === 'hash'">
						<FieldLabel>Heading ID (optional)</FieldLabel>
						<FieldDescription
							>Links to a heading on the page, e.g. “introduction”.</FieldDescription
						>
						<Input :value="draft.hash" @value-change="(hash) => update({ hash })" />
						<FieldError v-if="error?.field === 'hash'" match>{{ message }}</FieldError>
					</Field>
				</template>
				<div class="popover-actions">
					<Button v-if="isActive" @click="remove">Remove link</Button>
					<Button type="submit" data-variant="solid">Apply</Button>
				</div>
			</form>
		</PopoverContent>
	</Popover>
</template>
