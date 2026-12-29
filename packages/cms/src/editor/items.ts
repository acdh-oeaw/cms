import type {
	ArrayField,
	Block,
	Field,
	Fields,
	ImageField,
	ObjectField,
} from "../schema/fields.ts";
import type { ReferenceField, TranslatedBlock } from "../schema/fields.ts";
import type { RichTextField } from "../schema/rich-text.ts";
import { createDefaultValue } from "../schema/fields.ts";
import { createSectionId } from "../schema/section-ids.ts";
import { extractText } from "../shared/text.ts";
import { moveItem } from "./form.ts";
import type { Option } from "./options.ts";

/**
 * Editing the items of an array, or blocks field, without any ui, and for any framework. All functions return new values,
 * since the items are part of the data of the form, and only their keys are state of the list.
 */

/**
 * The items of a list, each with a key. Items do not all have ids of their own: keyed by index, e.g. a rich text editor,
 * which only reads its initial value, would stay at its position when items are reordered, rather than move with its item.
 */
export interface KeyedItems<T> {
	items: ReadonlyArray<T>;
	keys: ReadonlyArray<string>;
}

let lastKey = 0;

function createKey(): string {
	lastKey += 1;

	return String(lastKey);
}

export function createKeys(items: ReadonlyArray<unknown>): Array<string> {
	return items.map(() => createKey());
}

/**
 * Returns the same keys while they match the items. Otherwise, the items were replaced, rather than edited with the
 * functions below: which ones are the same cannot be told, so all of them get new keys.
 */
export function syncKeys(
	keys: ReadonlyArray<string>,
	items: ReadonlyArray<unknown>,
): ReadonlyArray<string> {
	return keys.length === items.length ? keys : createKeys(items);
}

export function addItem<T>(list: KeyedItems<T>, item: T): KeyedItems<T> {
	return { items: [...list.items, item], keys: [...list.keys, createKey()] };
}

/** Moves the item at `from` to before the item at `before`, or to the end for `items.length`. */
export function moveKeyedItem<T>(list: KeyedItems<T>, from: number, before: number): KeyedItems<T> {
	return { items: moveItem(list.items, from, before), keys: moveItem(list.keys, from, before) };
}

/** `copyItem` returns what is added, e.g. with ids of its own, see `renewSectionIds()`. */
export function duplicateItem<T>(
	list: KeyedItems<T>,
	index: number,
	copyItem: (item: T) => T,
): KeyedItems<T> {
	return {
		items: list.items.toSpliced(index + 1, 0, copyItem(structuredClone(list.items[index]!))),
		keys: list.keys.toSpliced(index + 1, 0, createKey()),
	};
}

export function removeItem<T>(list: KeyedItems<T>, index: number): KeyedItems<T> {
	return { items: list.items.toSpliced(index, 1), keys: list.keys.toSpliced(index, 1) };
}

/** Whether moving an item to before `before` changes anything: right before, or after itself, does not. */
export function isMove(from: number | null, before: number): boolean {
	return from != null && before !== from && before !== from + 1;
}

/** The index of an item after it was moved. */
export function getMovedIndex(from: number, before: number): number {
	return before > from ? before - 1 : before;
}

/** The keys of the items which are collapsed at first: a list starts as an overview, unless there is nothing to choose from. */
export function getInitiallyCollapsed(keys: ReadonlyArray<string>): ReadonlySet<string> {
	return new Set(keys.length > 1 ? keys : []);
}

export function toggleCollapsed(collapsed: ReadonlySet<string>, key: string): ReadonlySet<string> {
	const next = new Set(collapsed);

	if (!next.delete(key)) {
		next.add(key);
	}

	return next;
}

export function isAllCollapsed(
	collapsed: ReadonlySet<string>,
	keys: ReadonlyArray<string>,
): boolean {
	return keys.every((key) => collapsed.has(key));
}

/** Expands all items if all of them are collapsed, and collapses them otherwise. */
export function toggleAllCollapsed(
	collapsed: ReadonlySet<string>,
	keys: ReadonlyArray<string>,
): ReadonlySet<string> {
	return new Set(isAllCollapsed(collapsed, keys) ? [] : keys);
}

/**
 * Fields for text without headings, lists, or blocks, e.g. a caption, or an answer in a quiz. A page can have hundreds of
 * them, so they should look like a text input, and only have a toolbar while they are used.
 */
export function isCompactField(field: RichTextField): boolean {
	return field.nodes.length === 0 && Object.keys(field.blocks).length === 0;
}

/** Whether items with these fields take up much space, because of lists, or long texts - unlike e.g. a label and a url. */
export function hasLongFields(fields: Fields): boolean {
	return Object.values(fields).some((field: Field) => {
		switch (field.kind) {
			case "blocks": {
				return true;
			}

			case "array": {
				/** Lists of e.g. references are short. */
				return ["array", "blocks", "object", "richText"].includes((field as ArrayField).item.kind);
			}

			case "richText": {
				return !isCompactField(field as RichTextField);
			}

			case "object": {
				return hasLongFields((field as unknown as { fields: Fields }).fields);
			}

			default: {
				return false;
			}
		}
	});
}

/** Whether the items of a list can be collapsed. Short ones are always shown in full. */
export function hasCollapsibleItems({ item }: ArrayField): boolean {
	return (
		item.kind === "object" && item.readOnly !== true && hasLongFields((item as ObjectField).fields)
	);
}

type ReferenceOptions = Readonly<Record<string, ReadonlyArray<Option>>>;

/**
 * The first text of an item, e.g. its title - to tell items apart while they are collapsed. Without any text, the title
 * of the first entry, or image, it references.
 */
export function getSummary(
	fields: Fields,
	data: Readonly<Record<string, unknown>>,
	referenceOptions: ReferenceOptions,
): string | undefined {
	const entries = Object.entries(fields);

	for (const [name, field] of entries) {
		const text = extractText({ [name]: field }, data);

		if (text !== "") {
			return text.split("\n")[0];
		}
	}

	for (const [name, field] of entries) {
		if (field.kind === "reference" || field.kind === "image") {
			const { collection } = field as ImageField | ReferenceField;
			const option = referenceOptions[collection]?.find(({ id }) => id === data[name]);

			if (option != null) {
				return option.label;
			}
		}
	}

	return undefined;
}

function toRecord(value: unknown): Record<string, unknown> {
	return value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** Like `getSummary()`, for a section of a blocks field, in the `locale` which is edited. */
export function getSectionSummary(
	block: Block | TranslatedBlock,
	data: unknown,
	referenceOptions: ReferenceOptions,
	locale?: string,
): string | undefined {
	const values = toRecord(data);
	const translations = toRecord(values.translations);
	/** In another language, rather than none. */
	const translation = toRecord(
		(locale != null ? translations[locale] : undefined) ?? Object.values(translations)[0],
	);

	return getSummary(
		{ ...block.translatedFields, ...block.fields },
		{ ...values, ...translation },
		referenceOptions,
	);
}

/** A section of a blocks field. */
export interface Section {
	id?: string;
	/** The name of its block. */
	type: string;
	data: unknown;
}

/**
 * Creates an empty section, translated to the same languages as the entry, see `editor.entryLocales` - which would not be
 * valid otherwise.
 */
export function createSection(
	type: string,
	block: Block | TranslatedBlock,
	entryLocales: ReadonlyArray<string> = [],
): Section {
	const { translatedFields } = block;

	return {
		id: createSectionId(),
		type,
		data: {
			...block.defaultValue(),
			...(translatedFields != null
				? {
						translations: Object.fromEntries(
							entryLocales.map((locale) => [locale, createDefaultValue(translatedFields)]),
						),
					}
				: {}),
		},
	};
}
