/** Everything an app's config module needs. Safe to import in the browser, see the `config` option of the integration. */

export { isTranslatable } from "./translations.ts";
export { createMediaCollection } from "../shared/media-collection.ts";
export {
	type ArrayField,
	type Block,
	type Blocks,
	type BlocksField,
	type Field,
	type Fields,
	type ImageField,
	type MultiSelectField,
	type NumberField,
	type ObjectField,
	type ReferenceField,
	type SelectField,
	type TranslatedBlock,
	type UrlField,
	hasTranslations,
} from "./fields.ts";
export type { RichTextField } from "./rich-text.ts";
export * from "./index.ts";
export { type RichTextHeading, addHeadingIds } from "./heading-ids.ts";
export { isEqual } from "./is-equal.ts";
export { type NumberedBlock, numberBlocks } from "./number-blocks.ts";
export { type EntryReference, collectReferences } from "./references.ts";
export {
	getCodeBlock,
	getLinkHref,
	getListItemContent,
	getTableRows,
	groupMarks,
	hasRichTextContent,
	isSafeHref,
	isTextNode,
	type HeadingLevel,
	type RichTextMark,
	type RichTextMarkGroup,
	type RichTextTableCell,
	type RichTextTextNode,
} from "./rich-text.ts";
