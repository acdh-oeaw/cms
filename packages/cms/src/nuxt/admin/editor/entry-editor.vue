<script setup lang="ts">
import { computed, onMounted, onScopeDispose, provide, shallowRef, useTemplateRef } from "vue";
import {
	type EntryConfirmation,
	deploymentMessages,
	entryActionLabels,
	getConfirmationMessage,
	getEntryStateLabel,
	getEntryTitle,
	getErrorMessage,
	getIncompleteMessage,
	getResultMessage,
	getReviewDescription,
} from "../../../admin/shared/messages.ts";
import type { EditorProps } from "../../../admin/pages-public.ts";
import { getEditorLanguages, getEntryLayout, getReviewActions } from "../../../editor/public.ts";
import { isTranslatable } from "../../../schema/public.ts";
import {
	Check,
	ChevronLeft,
	Copy,
	EllipsisVertical,
	ExternalLink,
	Eye,
	Globe,
	History,
	MessageSquareReply,
	MessageSquareX,
	Plus,
	Trash2,
	Undo2,
} from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import { Dialog, DialogBackdrop, DialogContent } from "@ui-sdk/vue/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/vue/menu";

import { blocks } from "virtual:acdh-cms/components";
import { config } from "virtual:acdh-cms/config";
import { editorBlocksKey } from "../../block-form.ts";
import ButtonLink from "../button-link.vue";
import EmptyState from "../empty-state.vue";
import ReviewBadge from "../review-badge.vue";
import StatusBadge from "../status-badge.vue";
import ConfirmDialog from "./confirm-dialog.vue";
import EntryChanges from "./entry-changes.vue";
import EntryComments from "./entry-comments.vue";
import EntryFields from "./entry-fields.vue";
import EntryId from "./entry-id.vue";
import EntryHistory from "./entry-history.vue";
import EntryUsages from "./entry-usages.vue";
import FieldsCard from "./fields-card.vue";
import IssueFields from "./issue-fields.vue";
import LanguageMenu from "./language-menu.vue";
import RequestChanges from "./request-changes.vue";
import { provideEntryEditor } from "./use-entry-editor.ts";

/** Only works in the browser. */
const props = defineProps<{ editor: EditorProps }>();

const { state, actions } = provideEntryEditor({ ...props.editor, config });

provide(editorBlocksKey, blocks);

const { locales } = config;
const deploymentIntents = { failed: "danger", pending: "info", ready: "success" } as const;
/** Neither changes. */
const { descriptor } = state.value;
const { translatedFields } = descriptor;
const layout = getEntryLayout(descriptor);
/** The field the id of a new entry is derived from, and shown after. */
const idSource =
	state.value.isNew && descriptor.kind === "collection" ? descriptor.slug.from : undefined;

const languages = computed(() => {
	const { locale } = state.value;

	return isTranslatable(descriptor) && locale != null
		? getEditorLanguages({ ...state.value, locale }, locales)
		: undefined;
});

const stateIntent = computed(() => {
	const { hasDraft, isPublished } = state.value;

	return isPublished ? (hasDraft ? "warning" : "success") : undefined;
});

const message = computed(() => {
	const { status, isDirty } = state.value;

	if (status.type === "busy") {
		return entryActionLabels[status.action];
	}

	if (isDirty) {
		return "Unsaved changes";
	}

	return status.type === "done" ? getResultMessage(status.result, locales) : "";
});

type Confirmation = Exclude<EntryConfirmation, { type: "copy-field" }>["type"];

const isConfirming = shallowRef(false);
/** Kept while the dialog closes. */
const confirmation = shallowRef<Confirmation>("delete");
const confirmationMessage = computed(() =>
	getConfirmationMessage({ type: confirmation.value }, { ...actions, ...state.value }, locales),
);

function confirm(type: Confirmation): void {
	confirmation.value = type;
	isConfirming.value = true;
}

const reviewActions = computed(() => getReviewActions(state.value));
const isRequestingChanges = shallowRef(false);

const isShowingHistory = shallowRef(false);

function onAction(action: string): void {
	switch (action) {
		case "approve":
		case "withdraw-review": {
			void actions.run(action);
			break;
		}

		case "request-changes": {
			isRequestingChanges.value = true;
			break;
		}

		case "history": {
			isShowingHistory.value = true;
			break;
		}

		default: {
			confirm(action as Confirmation);
		}
	}
}

function onConfirm(): void {
	if (confirmation.value === "remove-translation") {
		actions.removeTranslation();
	} else {
		void actions.run(confirmation.value);
	}
}

/** Changes with the title, and when the buttons wrap. The toolbars of rich text fields stay below it. */
const form = useTemplateRef("form");
const isInvalid = computed(() => {
	const { status } = state.value;

	return (
		status.type === "error" &&
		(status.error.code === "invalid-fields" || status.error.code === "invalid-entry")
	);
});

const header = useTemplateRef("header");
const headerSize = shallowRef(0);
onMounted(() => {
	const observer = new ResizeObserver(([entry]) => {
		headerSize.value = entry!.borderBoxSize[0]!.blockSize;
	});
	observer.observe(header.value!);
	onScopeDispose(() => {
		observer.disconnect();
	});
});

const canDiscard = computed(() => state.value.hasDraft && state.value.isPublished);
</script>

<template>
	<form
		ref="form"
		novalidate
		:data-entry-layout="layout.side != null ? 'side' : undefined"
		:style="{ '--entry-header-block-size': `${headerSize}px` }"
		@submit.prevent="actions.run('save')"
	>
		<header ref="header">
			<div class="heading">
				<a :href="state.backUrl"><ChevronLeft aria-hidden="true" />{{ descriptor.label }}</a>
				<h1>{{ getEntryTitle(state) }}</h1>
				<div class="status">
					<StatusBadge :intent="stateIntent">{{ getEntryStateLabel(state) }}</StatusBadge>
					<ReviewBadge
						v-if="state.hasDraft && state.review != null"
						:status="state.review.status"
					/>
					<span aria-live="polite">{{ message }}</span>
				</div>
			</div>
			<div class="actions">
				<LanguageMenu
					v-if="languages != null"
					:languages="languages"
					:compare-locale="state.compareLocale"
					@compare="actions.compareWith"
					@select="actions.selectLocale"
					@remove="confirm('remove-translation')"
				/>
				<EntryChanges v-if="state.isPublished && (state.hasDraft || state.isDirty)" />
				<EntryComments v-if="!state.isNew" :target="props.editor.target" />
				<ButtonLink v-if="state.previewUrl != null" :href="state.previewUrl" target="_blank">
					<Eye aria-hidden="true" />
					Preview
				</ButtonLink>
				<ButtonLink v-if="state.siteUrl != null" :href="state.siteUrl" target="_blank">
					<ExternalLink aria-hidden="true" />
					View on site
				</ButtonLink>
				<Menu
					v-if="
						canDiscard ||
						reviewActions.canWithdraw ||
						state.canDelete ||
						state.hasHistory ||
						state.canPublishLocale
					"
					@action="onAction"
				>
					<MenuTrigger aria-label="More actions" :disabled="state.isBusy">
						<EllipsisVertical aria-hidden="true" />
					</MenuTrigger>
					<MenuContent align="end">
						<MenuItem v-if="state.canPublishLocale" value="publish-locale">
							<Globe aria-hidden="true" />
							Publish only {{ languages?.selected.label }}
						</MenuItem>
						<MenuItem v-if="reviewActions.canApprove" value="approve">
							<Check aria-hidden="true" />
							Approve
						</MenuItem>
						<MenuItem v-if="reviewActions.canRequestChanges" value="request-changes">
							<MessageSquareReply aria-hidden="true" />
							Request changes
						</MenuItem>
						<MenuItem v-if="reviewActions.canWithdraw" value="withdraw-review">
							<MessageSquareX aria-hidden="true" />
							Withdraw review request
						</MenuItem>
						<MenuItem v-if="state.hasHistory" value="history">
							<History aria-hidden="true" />
							History
						</MenuItem>
						<MenuItem v-if="canDiscard" value="discard">
							<Undo2 aria-hidden="true" />
							Discard draft
						</MenuItem>
						<MenuItem v-if="state.canDelete" value="delete" class="danger">
							<Trash2 aria-hidden="true" />
							Delete
						</MenuItem>
					</MenuContent>
				</Menu>
				<Button
					type="submit"
					:data-variant="state.canPublish || reviewActions.canRequest ? undefined : 'solid'"
					:disabled="state.isBusy"
				>
					Save draft
				</Button>
				<Button
					v-if="reviewActions.canRequest"
					data-variant="solid"
					:disabled="state.isBusy"
					@click="actions.run('review')"
				>
					Request review
				</Button>
				<Button
					v-if="state.canPublish"
					data-variant="solid"
					:disabled="state.isBusy"
					@click="actions.run('publish')"
				>
					Publish
				</Button>
			</div>
		</header>

		<div v-if="state.hasDraft && state.review?.note != null" class="note" data-intent="warning">
			<p>{{ getReviewDescription(state.review) }}</p>
			<p class="review-note" v-text="state.review.note" />
		</div>

		<div v-if="state.status.type === 'error'" class="note" data-intent="danger">
			<p role="alert">{{ getErrorMessage(state.status.error, locales) }}</p>
			<IssueFields v-if="isInvalid && state.issueFields.length > 0" :form="form" />
		</div>

		<div
			v-if="state.deployment != null"
			class="note"
			:data-intent="deploymentIntents[state.deployment]"
		>
			<p role="status">{{ deploymentMessages[state.deployment] }}</p>
		</div>

		<!-- A hint, since saving an incomplete draft is fine. -->
		<div
			v-if="state.isIncomplete && !isInvalid && state.issueFields.length > 0"
			class="note"
			data-intent="info"
		>
			<p>{{ getIncompleteMessage(state) }}</p>
			<IssueFields :form="form" />
		</div>

		<!-- The layout of the admin ui is wider with fields at the side. -->
		<div class="container">
			<div class="columns" :data-side="layout.side != null ? '' : undefined">
				<div class="column">
					<FieldsCard v-if="languages?.isMissing">
						<EntryId v-if="idSource != null && Object.hasOwn(translatedFields ?? {}, idSource)" />
						<EmptyState>
							This entry is not translated to {{ languages.selected.label }} yet.
							<div class="actions">
								<Button @click="() => actions.addTranslation()">
									<Plus aria-hidden="true" />
									Add translation
								</Button>
								<Button
									v-for="source in languages.others"
									:key="source.id"
									@click="() => actions.addTranslation(source.id)"
								>
									<Copy aria-hidden="true" />
									Copy from {{ source.label }}
								</Button>
							</div>
						</EmptyState>
					</FieldsCard>
					<EntryFields :fields="layout.main" :id-source="idSource" />
				</div>
				<div v-if="layout.side != null" class="column">
					<EntryFields :fields="layout.side" />
				</div>
			</div>
		</div>
	</form>

	<!-- Outside of the form, since it would submit it. -->
	<ConfirmDialog
		v-model:open="isConfirming"
		v-bind="confirmationMessage"
		:is-destructive="confirmation !== 'publish-locale'"
		@confirm="onConfirm"
	>
		<EntryUsages v-if="confirmation === 'delete'" :target="props.editor.target" />
	</ConfirmDialog>
	<RequestChanges
		v-model:open="isRequestingChanges"
		@confirm="(note) => actions.run('request-changes', { note })"
	/>
	<Dialog v-model:open="isShowingHistory">
		<DialogBackdrop />
		<DialogContent class="wide-dialog">
			<EntryHistory :target="props.editor.target" @close="isShowingHistory = false" />
		</DialogContent>
	</Dialog>
</template>

<style scoped>
form {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
}

/** Spans the padding of the layout. Below the header of the layout on narrow viewports. */
header {
	position: sticky;
	inset-block-start: 3.5rem;
	z-index: 20;
	display: flex;
	flex-wrap: wrap;
	align-items: end;
	justify-content: space-between;
	gap: 0.75rem 1.5rem;
	margin-block-start: -1rem;
	padding-block: 1rem;
	border-block-end: 1px solid var(--border);
	background: var(--bg);
}

@media (width >= 48rem) {
	header {
		inset-block-start: 0;
	}
}

.heading {
	min-inline-size: 0;
}

.heading a {
	display: inline-flex;
	align-items: center;
	gap: 0.25rem;
	color: var(--muted-fg);
	font-size: 0.875rem;
}

.heading a svg {
	inline-size: 1rem;
	block-size: 1rem;
}

h1 {
	overflow: hidden;
	font-size: 1.5rem;
	font-weight: 600;
	line-height: 2rem;
	text-overflow: ellipsis;
}

.status,
.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
}

.status {
	color: var(--muted-fg);
	font-size: 0.875rem;
	line-height: 1.5rem;
}

.note {
	font-size: 0.875rem;
}

.note > :first-child {
	font-weight: 500;
}

.review-note {
	white-space: pre-wrap;
}

.container {
	container-type: inline-size;
}

.columns {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	align-items: start;
	gap: 1.5rem;
}

@container (width >= 56rem) {
	.columns[data-side] {
		grid-template-columns: minmax(0, 1fr) 20rem;
	}
}

@container (width >= 72rem) {
	.columns[data-side] {
		grid-template-columns: minmax(0, 1fr) 24rem;
	}
}

.column {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
}

.danger {
	color: var(--danger-subtle-fg);
}
</style>
