import type { Change } from "../../schema/changes.ts";
import type { Locales } from "../../schema/config.ts";
import type { CommentField } from "../../schema/comment-fields.ts";
import type { Blocks, Field } from "../../schema/fields.ts";
import type { DeploymentStatus } from "../../deployments/types.ts";
import type { IssueReason } from "../../schema/messages.ts";
import type {
	EntryAction,
	EntryEditor,
	EntryEditorError,
	EntryEditorResult,
	EntryEditorState,
} from "../../editor/entry-editor.ts";
import type { IssueField } from "../../editor/issue-fields.ts";
import type { EditorLanguages, LanguageStatus } from "../../editor/languages.ts";
import type { MediaUpload, MediaUploadError } from "../../editor/media-uploads.ts";
import type {
	LinkError,
	RichTextAction,
	TableAction,
	TextStyle,
} from "../../editor/rich-text-toolbar.ts";
import type { NavigationItem, NavigationSection } from "./options.ts";
import type { CommentSummary, EntrySummary, VersionSummary } from "../../summaries.ts";
import type { EntryFilterStatus } from "./entry-filter.ts";
import type { EntryList } from "./entry-list.ts";
import type { PageTitle, ReviewSummary, SignInError } from "../page-props.ts";

/** The admin ui is in English. Everything it is built on returns codes, which are described here. */

export function getIssueMessage(reason: IssueReason): string {
	switch (reason.code) {
		case "custom": {
			return reason.message;
		}

		case "date": {
			return "Must be a date.";
		}

		case "datetime": {
			return "Must be a date and time.";
		}

		case "duplicates": {
			return "Must not contain duplicates.";
		}

		case "email": {
			return "Must be an email address.";
		}

		case "integer": {
			return "Must be a whole number.";
		}

		case "invalid": {
			return reason.expected != null ? `Must be ${reason.expected}.` : "Not valid.";
		}

		case "link": {
			return "Must be an http(s), mailto, tel, or relative url.";
		}

		case "max-length": {
			return `Must have at most ${String(reason.max)} characters or items.`;
		}

		case "min-length": {
			return `Must have at least ${String(reason.min)} characters or items.`;
		}

		case "not-translated": {
			return "This section is not translated yet.";
		}

		case "option": {
			return "Select one of the options.";
		}

		case "read-only": {
			return "Cannot be changed.";
		}

		case "required": {
			return "Required.";
		}

		case "slug": {
			return "Must only contain lowercase letters, digits, and single hyphens.";
		}

		case "url": {
			return "Must be a url, e.g. https://example.org.";
		}
	}
}

function formatTime(date: Date): string {
	return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function formatDateTime(value: string): string {
	return new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

/** Also describes the status of an entry in the list. */
export const entryStatusLabels: Readonly<Record<EntryFilterStatus, string>> = {
	changed: "Unpublished changes",
	draft: "Not published yet",
	invalid: "Incomplete, or needs fixing",
	untranslated: "Not translated",
};

export function getEntryCount(count: number): string {
	return `${String(count)} ${count === 1 ? "entry" : "entries"}`;
}

/** Names a few missing languages, and counts more. `count` is how many languages there are. */
export function getMissingTranslations(missing: ReadonlyArray<string>, count: number): string {
	return missing.length <= 2
		? `Not translated: ${missing.join(", ")}`
		: `Translated to ${String(count - missing.length)} of ${String(count)}`;
}

/** E.g. "Link 2", to tell the items of a list apart. */
export function getItemLabel(label: string, index: number): string {
	return `${label} ${String(index + 1)}`;
}

export function getSectionLabel(blocks: Blocks, type: string, index: number): string {
	return getItemLabel(blocks[type]?.label ?? type, index);
}

export function getUnknownSectionMessage(type: string): string {
	return `Unknown block type "${type}".`;
}

/** Sections can only be translated to languages the entry is translated to. */
export function getMissingSectionTranslationMessage(
	language: string,
	isEntryTranslated: boolean,
): string {
	return isEntryTranslated
		? `This section is not translated to ${language} yet.`
		: `This entry is not translated to ${language} yet. Add the translation above.`;
}

/** For screen readers, after moving the item of a list to `index`. */
export function getMoveMessage(label: string, index: number, count: number): string {
	return `${label} moved to position ${String(index + 1)} of ${String(count)}.`;
}

function getLocaleLabel(locales: Locales, name: string): string {
	return locales[name]?.label ?? name;
}

/** Of the editor, uploads, and the api. */
export function getErrorMessage(
	error: EntryEditorError | MediaUploadError,
	locales: Locales = {},
): string {
	switch (error.code) {
		case "already-exists": {
			return "There already is an entry with this id.";
		}

		case "entry-changed": {
			return "Someone else changed this entry in the meantime. Reload to see their changes. Copy yours before, if you have any.";
		}

		case "entry-deleted": {
			return "Someone else deleted this entry in the meantime.";
		}

		case "file-exists": {
			return `This file is already in the media library, as “${error.file.label}”.`;
		}

		case "file-in-use": {
			return "This file is still used, and cannot be deleted.";
		}

		case "file-too-large": {
			return `Files must be smaller than ${String(Math.round(error.maxSize / 1024 / 1024))} mb.`;
		}

		case "forbidden": {
			return "Only editors can publish, decide on reviews, or delete published entries, and comments of others.";
		}

		case "invalid-entry":
		case "invalid-fields": {
			if (error.code === "invalid-fields" && error.publishableLocale != null) {
				const label = getLocaleLabel(locales, error.publishableLocale);

				return `Please fix the highlighted fields, or go back to ${label}, and select “Publish only ${label}” in the menu.`;
			}

			return "Please fix the highlighted fields.";
		}

		case "merge-conflict": {
			const labels = error.fields.map(({ label, locale }) =>
				locale != null ? `“${label}” (${getLocaleLabel(locales, locale)})` : `“${label}”`,
			);

			return `Someone else also changed ${[...new Set(labels)].join(", ")} in the meantime. Copy your changes, then reload to see theirs.`;
		}

		case "merged-before-review": {
			return "Draft saved, with changes someone else made in the meantime. Check these, then request the review again.";
		}

		case "missing-id": {
			return "Please enter an id, or a title, to save a draft.";
		}

		case "network": {
			return "The request failed. Check your connection, and try again.";
		}

		case "no-comment": {
			return "Someone else deleted this comment in the meantime.";
		}

		case "no-draft": {
			return "There is no draft of this entry. Save a draft first.";
		}

		case "no-review": {
			return "The review request was withdrawn in the meantime. Reload to see the latest version.";
		}

		case "not-found": {
			return "This entry does not exist anymore.";
		}

		case "not-signed-in": {
			return "Your session has expired. Sign in again in another tab, then try again.";
		}

		case "publish-conflict": {
			return "Someone else changed this entry in the meantime. Save a draft to add their changes to yours, then publish both.";
		}

		case "rate-limited": {
			return `The content storage is limiting requests right now. Your changes are not lost - try again after ${formatTime(new Date(error.retryAt))}.`;
		}

		case "try-again": {
			return "The content is changing too quickly to save. Please try again.";
		}

		case "unsupported-file-type": {
			return "This file type is not supported.";
		}

		case "upload-expired": {
			return "The upload has expired. Please try again.";
		}

		case "upload-failed": {
			return "The file could not be uploaded. Please try again.";
		}

		case "invalid-request":
		case "unknown": {
			return `Something went wrong (${String(error.status)}).`;
		}
	}
}

export function getResultMessage(result: EntryEditorResult, locales: Locales): string {
	const time = formatTime(result.at);

	switch (result.action) {
		case "approve": {
			return `Approved at ${time}`;
		}

		case "request-changes": {
			return `Changes requested at ${time}`;
		}

		case "publish": {
			return `Published at ${time}`;
		}

		case "publish-locale": {
			return `${getLocaleLabel(locales, result.locale)} published at ${time}`;
		}

		case "review": {
			return `Review requested at ${time}`;
		}

		case "save": {
			return `${result.isIncomplete ? "Incomplete draft" : "Draft"} saved at ${time}${result.isMerged ? ", with changes someone else made in the meantime" : ""}`;
		}

		case "withdraw-review": {
			return "Review request withdrawn";
		}
	}
}

/** While something is done, see `EntryEditorState["status"]`. */
export const entryActionLabels: Readonly<Record<EntryAction, string>> = {
	approve: "Approving…",
	delete: "Deleting…",
	discard: "Discarding draft…",
	publish: "Publishing…",
	"publish-locale": "Publishing…",
	"request-changes": "Requesting changes…",
	review: "Requesting review…",
	save: "Saving draft…",
	"withdraw-review": "Withdrawing review request…",
};

/** After publishing, for sites which have to be deployed to show it, see `EntryEditorState["deployment"]`. */
export const deploymentMessages: Readonly<Record<DeploymentStatus, string>> = {
	failed:
		"Updating the site failed, so it does not show the published changes yet. They are saved, and part of the next update.",
	pending:
		"The site is being updated with the published changes. This can take several minutes, and goes on when you leave this page.",
	ready: "The published changes are on the site.",
};

export function getEntryStateLabel(
	state: Pick<EntryEditorState, "hasDraft" | "isPublished">,
): string {
	if (state.isPublished) {
		return state.hasDraft ? "Unpublished changes" : "Published";
	}

	return state.hasDraft ? "Draft, not published yet" : "Not saved yet";
}

export function getEntryTitle(state: Pick<EntryEditorState, "descriptor" | "title">): string {
	return state.title ?? `New ${state.descriptor.label.toLowerCase()} entry`;
}

/** What to ask for before it is done, since the editor does not. */
export type EntryConfirmation =
	| { type: "copy-field"; label: string; from: string }
	| { type: "delete" | "discard" | "publish-locale" | "remove-translation" };

export function getConfirmationMessage(
	confirmation: EntryConfirmation,
	editor: Pick<EntryEditor, "descriptor" | "getSharedChanges" | "isPublished" | "locale" | "title">,
	locales: Locales,
): { title: string; description: string; action: string } {
	const title = getEntryTitle(editor);
	const locale = editor.locale != null ? getLocaleLabel(locales, editor.locale) : "";

	switch (confirmation.type) {
		case "copy-field": {
			return {
				title: `Replace “${confirmation.label}” in ${locale}?`,
				description: `What was entered will be replaced with a copy from ${confirmation.from}.`,
				action: "Replace",
			};
		}

		case "delete": {
			return {
				title: "Delete this entry?",
				description: editor.isPublished
					? `“${title}” will be removed from the website, together with any unpublished changes. It can only be restored from the repository history.`
					: `The draft of “${title}” will be deleted.`,
				action: "Delete",
			};
		}

		case "discard": {
			return {
				title: "Discard this draft?",
				description: `The unpublished changes to “${title}” will be lost. The published version stays as it is.`,
				action: "Discard draft",
			};
		}

		case "publish-locale": {
			const { sharedChanges, hasNewSections } = editor.getSharedChanges();

			return {
				title: `Publish only ${locale}?`,
				description: [
					"Changes to other languages stay in the draft.",
					sharedChanges.length > 0 &&
						`These changes are for all languages, and are published too: ${sharedChanges.join(", ")}.`,
					hasNewSections && "New sections are published in all languages.",
				]
					.filter((sentence) => sentence !== false)
					.join(" "),
				action: `Publish ${locale}`,
			};
		}

		case "remove-translation": {
			return {
				title: `Remove the ${locale} translation?`,
				description: `Everything entered in ${locale} will be removed from this entry. It stays on the website until you publish.`,
				action: "Remove translation",
			};
		}
	}
}

/** For the id of a new entry. */
export function getIdMessage(state: Pick<EntryEditorState, "id" | "idIssues">): string {
	return state.id === ""
		? "Enter an id."
		: state.idIssues.map((issue) => getIssueMessage(issue.reason)).join(" ");
}

/** For references, and links, to an entry which is not in the options. */
export function getMissingReferenceMessage(id: string): string {
	return `Missing entry “${id}”: it is not published, or does not exist anymore.`;
}

/** Before deleting an entry: how many others use it. */
export function getUsagesMessage(count: number): string {
	return count === 0
		? "No other entries use it."
		: count === 1
			? "Another entry still uses it, and would lose the link or reference:"
			: `${String(count)} other entries still use it, and would lose the link or reference:`;
}

export const languageStatusLabels: Readonly<Record<LanguageStatus, string>> = {
	incomplete: "Incomplete",
	"needs-fixing": "Needs fixing",
	"not-translated": "Not translated",
};

/** Of how many languages the entry is translated to, unless it is to all of them. */
export function getTranslationProgress(languages: EditorLanguages): string | undefined {
	const { items, translated } = languages;

	return translated < items.length ? `${String(translated)} of ${String(items.length)}` : undefined;
}

/** For the button which opens the menu to switch the language. */
export function getLanguageMenuLabel(languages: EditorLanguages): string {
	const progress = getTranslationProgress(languages);

	return [
		`Language: ${languages.selected.label}`,
		progress != null && `translated to ${progress} languages`,
		languages.hasOtherIssues && "other languages need fixing",
	]
		.filter((part) => part !== false)
		.join(", ");
}

/** For the button next to a translated field. */
export function getCopyFieldLabel(field: Field, localeLabel: string): string {
	return `${field.label} in ${localeLabel}: copy from another language`;
}

export function getPageTitle(title: PageTitle): string {
	switch (title.page) {
		case "content": {
			return title.label;
		}

		case "dashboard": {
			return "Dashboard";
		}

		case "login": {
			return "Sign in";
		}

		case "media": {
			return "Media library";
		}

		case "new-entry": {
			return `New ${title.label}`;
		}
	}
}

export const reviewLabels: Readonly<Record<ReviewSummary["status"], string>> = {
	approved: "Approved",
	"changes-requested": "Changes requested",
	requested: "Ready for review",
};

/** Only drafts can be saved before they are complete. */
export function getInvalidEntryLabel(status: EntrySummary["status"]): string {
	return status === "published" ? "Needs fixing" : "Incomplete";
}

/** How many entries there are, and how many of them are in the language of the list. */
export function getEntryListDescription(
	list: Pick<EntryList, "language" | "total" | "translated">,
): string {
	const count = getEntryCount(list.total);

	return list.language != null
		? `${String(list.translated)} of ${count} translated to ${list.language.label}`
		: count;
}

/** Of a user, for an avatar. */
export function getInitials(name: string): string {
	return name
		.split(/\s+/)
		.filter((part) => part !== "")
		.slice(0, 2)
		.map((part) => part[0]!.toUpperCase())
		.join("");
}

/** For the toolbar of rich text fields. */
export const richTextActionLabels: Readonly<Record<RichTextAction, string>> = {
	bold: "Bold",
	italic: "Italic",
	underline: "Underline",
	strike: "Strikethrough",
	code: "Code",
	subscript: "Subscript",
	superscript: "Superscript",
	bulletList: "Bulleted list",
	orderedList: "Numbered list",
	blockquote: "Quote",
	codeBlock: "Code block",
	horizontalRule: "Horizontal rule",
	undo: "Undo",
	redo: "Redo",
};

export const tableActionLabels: Readonly<Record<TableAction, string>> = {
	insert: "Insert table",
	"row-above": "Add row above",
	"row-below": "Add row below",
	"column-before": "Add column before",
	"column-after": "Add column after",
	"header-row": "Turn header row on or off",
	"header-column": "Turn header column on or off",
	"delete-row": "Delete row",
	"delete-column": "Delete column",
	delete: "Delete table",
};

export function getTextStyleLabel(style: TextStyle): string {
	return style === "paragraph" ? "Paragraph" : `Heading ${style.replace("heading-", "")}`;
}

export function getLinkErrorMessage(error: LinkError): string {
	switch (error.code) {
		case "entry-required": {
			return "Choose an entry.";
		}

		case "invalid-hash": {
			return "Enter an ID without spaces.";
		}

		case "invalid-url": {
			return "Enter an http(s), mailto, tel, or relative url.";
		}
	}
}

/** Which files can be uploaded. */
export function getFileTypesMessage(onlyImages: boolean): string {
	return onlyImages
		? "Images (jpeg, png, webp, avif, gif, svg)."
		: "Images (jpeg, png, webp, avif, gif, svg), documents (pdf, docx, pptx, xlsx, csv, rmd), mp4, and zip.";
}

export function getUploadMessage(upload: MediaUpload): string {
	switch (upload.status) {
		case "done": {
			return `${upload.name}: uploaded.`;
		}

		case "duplicate": {
			return `${upload.name}: already in the media library, as “${upload.existing.label}”.`;
		}

		case "error": {
			return `${upload.name}: ${getErrorMessage(upload.error)}`;
		}

		case "uploading": {
			return `${upload.name}: uploading…`;
		}
	}
}

/** Instead of an image. `id` is empty if none was chosen. */
export function getNoImageMessage(id: string): string {
	return id !== "" ? `Missing media "${id}"` : "No image selected.";
}

export const changeLabels: Readonly<Record<Change["type"], string>> = {
	added: "Added",
	changed: "Changed",
	moved: "New order",
	removed: "Removed",
};

/** Instead of the paragraphs, or items, which did not change. */
export function getUnchangedMessage(field: Field, count: number): string {
	const [one, many] =
		field.kind === "richText" ? ["paragraph or block", "paragraphs or blocks"] : ["item", "items"];

	return `${String(count)} unchanged ${count === 1 ? one! : many!}`;
}

export function getChangesDescription({ isDirty }: Pick<EntryEditorState, "isDirty">): string {
	return `Compared with the published version${isDirty ? ", including unsaved changes" : ""}.`;
}

/** For the list of published versions, or the one which is compared. */
export function getHistoryMessage(version: VersionSummary | undefined): {
	title: string;
	description: string;
} {
	return version != null
		? {
				title: `Version of ${formatDateTime(version.at)}`,
				description: `By ${version.author}. This is what restoring it would change in the editor, where you can check it before you save.`,
			}
		: { title: "History", description: "All published versions of this entry." };
}

/** What a version uses, but is gone, see `getMissingReferences()` of the editor. */
export function getMissingReferencesMessage(
	missing: ReturnType<EntryEditor["getMissingReferences"]>,
	collectionLabels: EntryEditor["collectionLabels"],
): string {
	const entries = missing.map(
		({ collection, id }) => `${collectionLabels[collection] ?? collection} “${id}”`,
	);

	return `This version uses entries which are not published, or do not exist anymore: ${entries.join(", ")}. The website leaves them out.`;
}

/** Above the list of fields which are left to do in an incomplete draft. */
export function getIncompleteMessage(
	editor: Pick<EntryEditorState, "canPublish" | "isPreviewIncomplete">,
): string {
	const { canPublish, isPreviewIncomplete } = editor;

	return `Before you can ${canPublish ? "publish" : "request a review"}${isPreviewIncomplete ? ", or see a preview" : ""}, complete:`;
}

/** Tells the language only of fields which are not shown right now. */
export function getIssueFieldLabel(
	{ labels, locale }: IssueField,
	currentLocale: string | undefined,
	locales: Locales,
): string {
	const label = labels.join(" › ");

	return locale != null && locale !== currentLocale
		? `${label} (${getLocaleLabel(locales, locale)})`
		: label;
}

/** What a comment is about, if it still exists. */
export function getCommentFieldLabel(field: CommentField | undefined): string {
	return field != null ? field.labels.join(" › ") : "About something which was removed";
}

/** `undefined` for open comments. */
export function getResolvedMessage(comment: CommentSummary): string | undefined {
	const { resolvedAt, resolvedBy = "" } = comment;

	return resolvedAt != null
		? `Resolved by ${resolvedBy}, ${formatDateTime(resolvedAt)}`
		: undefined;
}

/** Who did what last, and when. */
export function getReviewDescription(review: ReviewSummary): string {
	const { status, requestedBy, requestedAt, decidedBy = "", decidedAt = "" } = review;

	switch (status) {
		case "approved": {
			return `Approved by ${decidedBy}, ${formatDateTime(decidedAt)}`;
		}

		case "changes-requested": {
			return `Changes requested by ${decidedBy}, ${formatDateTime(decidedAt)}`;
		}

		case "requested": {
			return `Review requested by ${requestedBy}, ${formatDateTime(requestedAt)}`;
		}
	}
}

export function getFileCount(count: number): string {
	return `${String(count)} ${count === 1 ? "file" : "files"}`;
}

export const signInErrors: Readonly<Record<SignInError, string>> = {
	denied: "Sign-in was cancelled.",
	failed: "Sign-in failed. Please try again.",
	forbidden: "Your account is not allowed to edit content. Ask a maintainer for access.",
};

export const navigationSections: Readonly<Record<NavigationSection["id"], string | undefined>> = {
	home: undefined,
	content: "Content",
	media: "Assets",
	site: "Site",
};

export function getNavigationLabel(item: NavigationItem): string {
	return item.label ?? getPageTitle({ page: item.page });
}
