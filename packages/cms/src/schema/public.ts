/** Everything an app's config module needs. Safe to import in the browser, see the `config` option of the integration. */

export { createMediaCollection } from "../shared/media-collection.ts";
export type { Field, Fields } from "./fields.ts";
export * from "./index.ts";
export { type NumberedBlock, numberBlocks } from "./number-blocks.ts";
export { type EntryReference, collectReferences } from "./references.ts";
export {
	getLinkHref,
	getTableRows,
	hasRichTextContent,
	isSafeHref,
	isTextNode,
	type RichTextMark,
	type RichTextTableCell,
} from "./rich-text.ts";
