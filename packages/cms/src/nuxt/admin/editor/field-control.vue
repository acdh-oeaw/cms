<script setup lang="ts">
import { computed, inject } from "vue";
import { getIssueMessage, getMissingReferenceMessage } from "../../../admin/shared/messages.ts";
import { type Path, canStayEmpty, getNestedIssues, toDotPath } from "../../../editor/public.ts";
import type {
	ArrayField,
	BlocksField,
	Field,
	ImageField,
	MultiSelectField,
	ObjectField,
	ReferenceField,
	RichTextField,
	SelectField,
	UrlField,
} from "../../../schema/public.ts";
import { Check, ChevronDown, X } from "@lucide/vue";
import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/vue/checkbox";
import {
	Combobox,
	ComboboxClear,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
} from "@ui-sdk/vue/combobox";
import {
	FieldDescription,
	FieldError,
	FieldLabel,
	FieldLegend,
	FieldSet,
	Field as FieldRoot,
} from "@ui-sdk/vue/field";
import { Input } from "@ui-sdk/vue/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/vue/select";
import { Textarea } from "@ui-sdk/vue/textarea";

import ArrayControl from "./array-control.vue";
import BlocksControl from "./blocks-control.vue";
import DateControl from "./date-control.vue";
import FieldsControl from "./fields-control.vue";
import ImageControl from "./image-control.vue";
import ItemIssues from "./item-issues.vue";
import NumberControl from "./number-control.vue";
import RichTextEditor from "./rich-text-editor.vue";
import { textLanguageKey, useEntryEditor, useForm } from "./use-entry-editor.ts";

const props = defineProps<{ field: Field; path: Path }>();

const { state } = useEntryEditor();
const { getValue, setValue: setFormValue, issues } = useForm();
const language = inject(textLanguageKey, undefined);

const value = computed(() => getValue(props.path));
const text = computed(() => (typeof value.value === "string" ? value.value : ""));

const error = computed(() => {
	const path = toDotPath(props.path);

	/** Nodes in rich text have no field of their own. */
	return (
		props.field.kind === "richText"
			? getNestedIssues(issues.value, path)
			: (issues.value.get(path) ?? [])
	)
		.map(getIssueMessage)
		.join(" ");
});
const isInvalid = computed(() => error.value !== "");

const isGroup = computed(() => ["array", "blocks", "object"].includes(props.field.kind));

function setValue(next: unknown): void {
	setFormValue(props.path, next);
}

/** Optional fields store nothing rather than an empty string, which e.g. an email field would reject. */
function setText(next: string | null): void {
	setValue(props.field.optional === true && (next ?? "") === "" ? undefined : (next ?? ""));
}

/** Browsers expect absolute urls in url inputs, so for others only the keyboard is the one for urls. */
const isRelativeUrl = computed(
	() => props.field.kind === "url" && (props.field as UrlField).allowRelative,
);

/** A selection cannot be cleared otherwise. Cannot clash with the value of an option. */
const noneOption = "\u0000none";
const options = computed(() => {
	const { options } = props.field as SelectField;

	return props.field.optional === true
		? [{ value: noneOption, label: "None" }, ...options]
		: [...options];
});

const entries = computed(() =>
	(state.value.referenceOptions[(props.field as ReferenceField).collection] ?? []).map(
		({ id, label }) => {
			return { value: id, label };
		},
	),
);

const description = computed(() => {
	const { description, kind } = props.field;
	/** Otherwise, the input is just empty, although there is a value. */
	const isMissing =
		kind === "reference" &&
		text.value !== "" &&
		!entries.value.some((entry) => entry.value === text.value);

	return [description, isMissing ? getMissingReferenceMessage(text.value) : undefined]
		.filter((sentence) => sentence != null)
		.join(" ");
});
</script>

<template>
	<!-- See `focusField()`. -->
	<div class="field" :data-field="toDotPath(path)">
		<div v-if="field.readOnly === true" class="read-only">
			<span>{{ field.label }}</span>
			<span>{{
				["string", "number", "boolean"].includes(typeof value) ? String(value) : "–"
			}}</span>
		</div>

		<FieldSet v-else-if="isGroup" class="group">
			<FieldLegend>
				{{ field.label }}
				<span v-if="canStayEmpty(field)" class="optional">(optional)</span>
			</FieldLegend>
			<FieldDescription v-if="description !== ''">{{ description }}</FieldDescription>
			<ArrayControl v-if="field.kind === 'array'" :field="field as ArrayField" :path="path" />
			<BlocksControl
				v-else-if="field.kind === 'blocks'"
				:field="field as BlocksField"
				:path="path"
			/>
			<FieldsControl v-else :fields="(field as ObjectField).fields" :path="path" />
			<ItemIssues :path="path" />
		</FieldSet>

		<RichTextEditor
			v-else-if="field.kind === 'richText'"
			:field="field as RichTextField"
			:value="value"
			:error="error"
			@change="setValue"
		/>

		<ImageControl
			v-else-if="field.kind === 'image'"
			:field="field as ImageField"
			:value="text"
			:error="error"
			@change="setText"
		/>

		<FieldRoot v-else-if="field.kind === 'boolean'" :invalid="isInvalid">
			<div class="checkbox">
				<Checkbox :checked="value === true" @checked-change="setValue">
					<CheckboxIndicator><Check aria-hidden="true" /></CheckboxIndicator>
				</Checkbox>
				<FieldLabel>{{ field.label }}</FieldLabel>
			</div>
			<FieldDescription v-if="description !== ''">{{ description }}</FieldDescription>
			<FieldError v-if="isInvalid" match>{{ error }}</FieldError>
		</FieldRoot>

		<FieldRoot v-else :invalid="isInvalid">
			<FieldLabel>
				{{ field.label }}
				<span v-if="canStayEmpty(field)" class="optional">(optional)</span>
			</FieldLabel>
			<FieldDescription v-if="description !== ''">{{ description }}</FieldDescription>

			<Textarea
				v-if="field.kind === 'textarea'"
				v-bind="language"
				rows="3"
				:value="text"
				@value-change="setText"
			/>
			<DateControl
				v-else-if="field.kind === 'date' || field.kind === 'datetime'"
				:label="field.label"
				:has-time="field.kind === 'datetime'"
				:value="text"
				@change="setText"
			/>
			<NumberControl v-else-if="field.kind === 'number'" :value="value" @change="setValue" />
			<Select
				v-else-if="field.kind === 'select'"
				:items="options"
				:value="text !== '' ? text : null"
				@value-change="(next) => setText(next === noneOption ? null : next)"
			>
				<SelectTrigger>
					<SelectValue placeholder="Select an option" />
					<ChevronDown aria-hidden="true" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem v-for="option in options" :key="option.value" :value="option.value">
						{{ option.label }}
					</SelectItem>
				</SelectContent>
			</Select>
			<CheckboxGroup
				v-else-if="field.kind === 'multiSelect'"
				:value="Array.isArray(value) ? value : []"
				@value-change="setValue"
			>
				<div class="options">
					<label v-for="option in (field as MultiSelectField).options" :key="option.value">
						<Checkbox :value="option.value">
							<CheckboxIndicator><Check aria-hidden="true" /></CheckboxIndicator>
						</Checkbox>
						{{ option.label }}
					</label>
				</div>
			</CheckboxGroup>
			<Combobox
				v-else-if="field.kind === 'reference'"
				:items="entries"
				:value="text !== '' ? text : null"
				@value-change="setText"
			>
				<div class="reference">
					<ComboboxInput placeholder="Search…" />
					<ComboboxClear :aria-label="`Clear ${field.label}`"
						><X aria-hidden="true"
					/></ComboboxClear>
				</div>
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
			<!-- Urls, and email addresses are not in a language. -->
			<Input
				v-else
				v-bind="field.kind === 'text' ? language : undefined"
				:type="isRelativeUrl ? 'text' : field.kind"
				:inputmode="isRelativeUrl ? 'url' : undefined"
				:value="text"
				@value-change="setText"
			/>

			<FieldError v-if="isInvalid" match>{{ error }}</FieldError>
		</FieldRoot>
	</div>
</template>

<style scoped>
.field {
	display: contents;
}

.optional {
	color: var(--muted-fg);
	font-weight: 400;
}

.read-only {
	display: flex;
	flex-direction: column;
	gap: 0.25rem;
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.read-only span:first-child {
	font-weight: 500;
}

.read-only span:last-child {
	color: var(--muted-fg);
	overflow-wrap: anywhere;
}

.group {
	--field-toolbar-inset: 0;

	display: flex;
	flex-direction: column;
	gap: 1rem;
	min-inline-size: 0;
	padding: 1rem;
	border: 1px solid var(--border);
	border-radius: var(--radius);
}

.checkbox {
	display: flex;
	align-items: center;
	gap: 0.5rem;
}

.options {
	display: flex;
	flex-direction: column;
	align-items: start;
	gap: 0.5rem;
}

.reference {
	display: flex;
	gap: 0.5rem;
}
</style>
