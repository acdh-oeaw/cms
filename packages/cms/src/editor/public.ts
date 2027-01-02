/**
 * For admin uis with components of their own: the state of the editor, uploads, and the client for the api. Runs in the
 * browser, with any framework: `@acdh-oeaw/cms/react` has hooks for react. The data for all pages is loaded with `@acdh-oeaw/cms/admin/pages`, on the server.
 */

export type { DeploymentStatus } from "../deployments/types.ts";
export * from "./client.ts";
export {
	type Issue,
	type IssuesByPath,
	type Path,
	canStayEmpty,
	getIn,
	getNestedIssues,
	groupIssues,
	moveItem,
	toDotPath,
	validate,
} from "./form.ts";
export { focusField } from "./focus-field.ts";
export { type IssueField, getIssueFields } from "./issue-fields.ts";
export { type EntryLayout, type LayoutFields, getEntryLayout } from "./layout.ts";
export {
	type CommentsActions,
	type CommentsState,
	type CommentsStore,
	createCommentsStore,
} from "./comments.ts";
export {
	type EntryHistoryActions,
	type EntryHistoryState,
	type EntryHistoryStore,
	createEntryHistoryStore,
} from "./entry-history.ts";
export {
	type KeyedItems,
	type Section,
	addItem,
	createKeys,
	createSection,
	duplicateItem,
	getInitiallyCollapsed,
	getMovedIndex,
	getSectionSummary,
	getSummary,
	hasCollapsibleItems,
	hasLongFields,
	isAllCollapsed,
	isCompactField,
	isMove,
	moveKeyedItem,
	removeItem,
	syncKeys,
	toggleAllCollapsed,
	toggleCollapsed,
} from "./items.ts";
export { createDefaultValue } from "../schema/fields.ts";
export { renewSectionIds } from "../schema/section-ids.ts";
export { type CommentField, getCommentFields, maxCommentLength } from "../schema/comment-fields.ts";
export { type Change, getChanges } from "../schema/changes.ts";
export { type DiffPart, type TextDiffPart, diffItems, diffText } from "../schema/diff.ts";
export type { IssueReason } from "../schema/messages.ts";
export { type EditorLanguages, type LanguageStatus, getEditorLanguages } from "./languages.ts";
export { type TextLanguage, getTextLanguage } from "./language.ts";
export { type Option, filterImages, filterMedia } from "./options.ts";
export { getContentTypeLabel } from "../shared/content-types.ts";
export { type ReviewActions, getReviewActions } from "./reviews.ts";
export { maxReviewNoteLength } from "../shared/review-note.ts";
export type { CommentSummary, ReviewSummary, VersionSummary } from "../summaries.ts";
export { type BlockStorage, createRichTextExtensions } from "./rich-text.ts";
export {
	type BlockDraft,
	type BlockForm,
	type BlockMedia,
	createBlockForm,
	expectBlock,
	getBlockField,
	isTranslatedField,
} from "./block-form.ts";
export {
	getBlockAttributes,
	getBlockIssues,
	getBlockText,
	setBlockValue,
} from "./rich-text-blocks.ts";
export {
	type LinkDraft,
	type LinkError,
	type RichTextAction,
	type RichTextToolbar,
	type RichTextToolbarState,
	type TableAction,
	type TextStyle,
	applyLink,
	getLinkDraft,
	hasHeadings,
	getRichTextToolbar,
	getRichTextToolbarState,
	getTableActions,
	insertBlock,
	removeLink,
	runRichTextAction,
	runTableAction,
	setTextStyle,
} from "./rich-text-toolbar.ts";
export { getRichTextValue, setRichTextValue } from "./rich-text-value.ts";
export {
	type EntryAction,
	type EntryEditor,
	type EntryEditorActions,
	type EntryEditorError,
	type EntryEditorOptions,
	type EntryEditorResult,
	type EntryEditorState,
	type EntryEditorStatus,
	type EntryEditorStore,
	createEntryEditorStore,
} from "./entry-editor.ts";
export {
	type MediaUpload,
	type MediaUploadOptions,
	type MediaUploadsState,
	type MediaUploadsStore,
	createMediaUploadsStore,
	fileTypes,
	imageTypes,
} from "./media-uploads.ts";
export {
	type TranslationSource,
	getTranslationPath,
	getTranslationSources,
	isEmptyValue,
} from "./translated-fields.ts";
export type { Store } from "./store.ts";
export {
	type FieldValue,
	diffRichText,
	getFieldValues,
	getValueText,
	removeLinks,
} from "./values.ts";
