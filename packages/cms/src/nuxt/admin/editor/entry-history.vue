<script setup lang="ts">
import { computed, useTemplateRef, watch } from "vue";
import {
	formatDateTime,
	getErrorMessage,
	getHistoryMessage,
	getMissingReferencesMessage,
} from "../../../admin/shared/messages.ts";
import { type EditorTarget, createEntryHistoryStore } from "../../../editor/public.ts";
import { Button } from "@ui-sdk/vue/button";
import { DialogClose, DialogDescription, DialogTitle } from "@ui-sdk/vue/dialog";

import StatusBadge from "../status-badge.vue";
import ChangesList from "./changes-list.vue";
import { useEntryEditor } from "./use-entry-editor.ts";
import { useStore } from "./use-store.ts";

/** The content of a dialog with the published versions of an entry, to compare, and restore. Loads them when shown. */
const props = defineProps<{ target: EditorTarget }>();
const emit = defineEmits<{ close: [] }>();

const { state, actions } = useEntryEditor();
const history = createEntryHistoryStore(props.target);
const historyState = useStore(history);
void history.load();

const selected = computed(() => historyState.value.selected);
const message = computed(() => getHistoryMessage(selected.value?.version));
const changes = computed(() =>
	selected.value?.data !== undefined ? actions.getRestoreChanges(selected.value.data) : [],
);
const missing = computed(() =>
	changes.value.length > 0 ? actions.getMissingReferences(selected.value!.data) : [],
);

/** The button which was pressed goes away, and with it the focus. */
const body = useTemplateRef("body");
watch(
	() => selected.value?.version.revision,
	() => {
		body.value?.focus({ preventScroll: true });
	},
	{ flush: "post" },
);

function restore(): void {
	actions.restore(selected.value!.data);
	emit("close");
}
</script>

<template>
	<DialogTitle>{{ message.title }}</DialogTitle>
	<DialogDescription>{{ message.description }}</DialogDescription>
	<!-- Starts at the top again, instead of where the list was scrolled to. -->
	<div
		:key="selected?.version.revision"
		ref="body"
		tabindex="-1"
		:aria-busy="historyState.isLoading"
		class="dialog-body"
	>
		<p v-if="historyState.error != null" role="alert" class="note" data-intent="danger">
			{{ getErrorMessage(historyState.error) }}
		</p>
		<template v-if="selected != null">
			<p v-if="selected.data === undefined">The entry was deleted with this version.</p>
			<template v-else>
				<p v-if="missing.length > 0" class="note" data-intent="warning">
					{{ getMissingReferencesMessage(missing, state.collectionLabels) }}
				</p>
				<ChangesList :changes="changes" />
			</template>
		</template>
		<template v-else>
			<p v-if="historyState.versions == null && historyState.isLoading">Loading…</p>
			<p v-else-if="historyState.versions?.length === 0">There are no published versions.</p>
			<ul v-else-if="historyState.versions != null">
				<li v-for="(version, index) in historyState.versions" :key="version.revision">
					<div>
						<div class="date">
							<time :datetime="version.at">{{ formatDateTime(version.at) }}</time>
							<StatusBadge v-if="index === 0" intent="success">Published now</StatusBadge>
						</div>
						<div class="muted">{{ version.author }}</div>
					</div>
					<Button
						:disabled="historyState.isLoading"
						:aria-label="`Compare version of ${formatDateTime(version.at)}`"
						@click="history.select(version)"
					>
						Compare
					</Button>
				</li>
			</ul>
			<Button
				v-if="historyState.hasMore"
				:disabled="historyState.isLoading"
				@click="history.loadMore()"
			>
				Show earlier versions
			</Button>
		</template>
	</div>
	<div class="popover-actions">
		<template v-if="selected != null">
			<Button @click="history.select(undefined)">Back</Button>
			<Button data-variant="solid" :disabled="changes.length === 0" @click="restore">
				Restore in editor
			</Button>
		</template>
		<DialogClose v-else>Close</DialogClose>
	</div>
</template>

<style scoped>
li {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem;
	padding-block: 0.75rem;
}

li + li {
	border-block-start: 1px solid var(--border);
}

.date {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	font-weight: 500;
}

.muted {
	color: var(--muted-fg);
}
</style>
