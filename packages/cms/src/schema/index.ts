import {
	array,
	blocks,
	boolean,
	date,
	datetime,
	email,
	image,
	multiSelect,
	number,
	object,
	reference,
	select,
	text,
	textarea,
	url,
} from "./fields.ts";
import { richText } from "./rich-text.ts";

export {
	collection,
	type CollectionName,
	type Config,
	defineConfig,
	type InferEntry,
	type InferStoredEntry,
	type InferUntranslatedEntry,
	type LocaleName,
	type LocaleOptions,
	type Locales,
	type Register,
	type RegisteredLocale,
	singleton,
	type SingletonName,
} from "./config.ts";
export { forEachField } from "./field-tree.ts";
export {
	block,
	type BlocksValue,
	EntryIdSchema,
	isReferenceField,
	optional,
	readOnly,
} from "./fields.ts";
export type { RichTextDocument, RichTextElementNode, RichTextNode } from "./rich-text.ts";

export const fields = {
	array,
	blocks,
	boolean,
	date,
	datetime,
	email,
	image,
	multiSelect,
	number,
	object,
	reference,
	richText,
	select,
	text,
	textarea,
	url,
};
