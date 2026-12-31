<script setup lang="ts">
import { getIssueFieldLabel } from "../../../admin/shared/messages.ts";
import { type IssueField, focusField } from "../../../editor/public.ts";

import { config } from "virtual:acdh-cms/config";
import { useEntryEditor } from "./use-entry-editor.ts";

/** The fields which are left to do. Selecting one leads to it. */
const props = defineProps<{ form: HTMLElement | null }>();

const { state, actions } = useEntryEditor();
const { locales } = config;

function select({ locale, path }: IssueField): void {
	if (locale != null && locale !== state.value.locale) {
		actions.selectLocale(locale);
	}

	void focusField(props.form!, path);
}
</script>

<template>
	<ul>
		<li v-for="field in state.issueFields" :key="`${field.path}:${field.labels.join()}`">
			<button type="button" @click="select(field)">
				{{ getIssueFieldLabel(field, state.locale, locales) }}
			</button>
		</li>
	</ul>
</template>

<style scoped>
ul {
	display: flex;
	flex-wrap: wrap;
	gap: 0.25rem 1rem;
	margin: 0.25rem 0 0;
	padding: 0;
	list-style: none;
}

button {
	border-radius: 0.125rem;
	font-weight: 500;
	text-align: start;
	text-decoration: underline;
	text-underline-offset: 0.25rem;
	cursor: pointer;
}

button:focus-visible {
	outline: 2px solid currentcolor;
	outline-offset: 2px;
}
</style>
