/**
 * For admin uis with components of their own: the state of the editor, uploads, and the client for the api. Runs in the
 * browser. The data for all pages is loaded with `@acdh-oeaw/cms/admin/pages`, on the server.
 */

export * from "./client.ts";
export {
	type Issue,
	type IssuesByPath,
	type Path,
	getNestedIssues,
	groupIssues,
	moveItem,
	toDotPath,
	validate,
} from "./form.ts";
export type { IssueReason } from "../schema/messages.ts";
export { type TextLanguage, getTextLanguage } from "./language.ts";
export type { Option } from "./options.ts";
export { type BlockStorage, createRichTextExtensions } from "./rich-text.ts";
export {
	type EntryAction,
	type EntryEditor,
	type EntryEditorError,
	type EntryEditorOptions,
	type EntryEditorResult,
	type EntryEditorStatus,
	useEntryEditor,
} from "./use-entry-editor.ts";
export { type MediaUpload, fileTypes, imageTypes, useMediaUploads } from "./use-media-uploads.ts";
