<script setup lang="ts">
import { getIdMessage } from "../../../admin/shared/messages.ts";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/vue/field";
import { Input } from "@ui-sdk/vue/input";

import { useEntryEditor } from "./use-entry-editor.ts";

/** The id of a new entry. */
const { state, actions } = useEntryEditor();
</script>

<template>
	<Field :invalid="state.showIssues && state.idIssues.length > 0">
		<FieldLabel>Id</FieldLabel>
		<FieldDescription>
			Used in the url. Derived from the field above, unless changed. Cannot be changed later.
		</FieldDescription>
		<Input :value="state.id" @value-change="(id) => actions.setId(id !== '' ? id : undefined)" />
		<FieldError v-if="state.showIssues && state.idIssues.length > 0" match>
			{{ getIdMessage(state) }}
		</FieldError>
	</Field>
</template>
