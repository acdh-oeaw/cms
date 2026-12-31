import type { AnyCollection, AnySingleton } from "../schema/config.ts";
import {
	type ArrayField,
	type BlocksField,
	type Field,
	type Fields,
	type ObjectField,
	type TranslatedBlock,
	translationsKey,
} from "../schema/fields.ts";
import type { RichTextField } from "../schema/rich-text.ts";
import { getIn } from "./form.ts";

/** A field with an issue, e.g. an empty one in an incomplete draft. */
export interface IssueField {
	/** The dot path, see `focusField()`. For custom blocks in rich text the one of the rich text. */
	path: string;
	/** From the outside in, e.g. `["Sections", "Hero 2", "Title"]`. */
	labels: ReadonlyArray<string>;
	/** Only for translated fields. */
	locale?: string;
}

function getNumberedLabel(index: number, label: string): string {
	return `${label} ${String(index + 1)}`;
}

/** The labels of the custom blocks an issue in rich text is in, and of the field in the innermost one. */
function getRichTextLabels(
	field: RichTextField,
	value: unknown,
	keys: ReadonlyArray<string>,
): Array<string> {
	const index = keys.indexOf("attrs");
	const type = index !== -1 ? getIn(value, [...keys.slice(0, index), "type"]) : undefined;
	const blocks = { ...field.blocks, ...field.inlineBlocks };

	if (typeof type !== "string" || !Object.hasOwn(blocks, type)) {
		return [];
	}

	const block = blocks[type]!;
	const inner = findField(
		block.fields,
		getIn(value, keys.slice(0, index + 1)),
		keys.slice(index + 1),
	);

	return [block.label, ...inner.labels];
}

interface FoundField {
	/** How many of the keys lead to the field. */
	depth: number;
	labels: Array<string>;
	locale?: string;
}

/** Follows `keys` through the fields, as far as there are fields. */
function findField(
	fields: Fields,
	data: unknown,
	keys: ReadonlyArray<string>,
	translatedFields?: Fields,
): FoundField {
	const [name, locale] = keys;

	if (name === translationsKey && translatedFields != null && locale != null) {
		const inner = findField(translatedFields, getIn(data, [name, locale]), keys.slice(2));

		/** Without a field, it is the translation which is missing. */
		return { ...inner, depth: inner.depth > 0 ? inner.depth + 2 : 0, locale };
	}

	if (name == null || !Object.hasOwn(fields, name)) {
		return { depth: 0, labels: [] };
	}

	const field = fields[name]!;
	const inner = findInField(field, getIn(data, [name]), keys.slice(1));

	return { ...inner, depth: inner.depth + 1, labels: [field.label, ...inner.labels] };
}

function findInField(field: Field, value: unknown, keys: ReadonlyArray<string>): FoundField {
	const none: FoundField = { depth: 0, labels: [] };

	switch (field.kind) {
		case "object": {
			return findField((field as ObjectField).fields, value, keys);
		}

		case "array": {
			if (keys.length === 0) {
				return none;
			}

			const { item } = field as ArrayField;
			const inner = findInField(item, getIn(value, keys.slice(0, 1)), keys.slice(1));
			const label = getNumberedLabel(Number(keys[0]), item.label);

			return { ...inner, depth: inner.depth + 1, labels: [label, ...inner.labels] };
		}

		case "blocks": {
			const section = getIn(value, keys.slice(0, 1)) as { type?: unknown; data?: unknown };
			const { blocks } = field as BlocksField;

			if (
				keys.length === 0 ||
				typeof section?.type !== "string" ||
				!Object.hasOwn(blocks, section.type)
			) {
				return none;
			}

			const block = blocks[section.type]! as TranslatedBlock;
			const label = getNumberedLabel(Number(keys[0]), block.label);
			const inner =
				keys[1] === "data"
					? findField(block.fields, section.data, keys.slice(2), block.translatedFields)
					: none;

			return {
				...inner,
				depth: inner.depth + (inner.depth > 0 ? 2 : 1),
				labels: [label, ...inner.labels],
			};
		}

		case "richText": {
			return { depth: 0, labels: getRichTextLabels(field as RichTextField, value, keys) };
		}

		default: {
			return none;
		}
	}
}

/** The fields which have issues, in the order of the form: translated ones are first. */
export function getIssueFields(
	descriptor: AnyCollection | AnySingleton,
	data: unknown,
	paths: Iterable<string>,
): Array<IssueField> {
	const found = new Map<string, IssueField>();

	for (const path of paths) {
		const keys = path.split(".");
		const { depth, labels, locale } = findField(
			descriptor.fields,
			data,
			keys,
			descriptor.translatedFields,
		);

		/** Without any, the issue is one of the whole entry. */
		if (labels.length > 0) {
			const field = {
				path: keys.slice(0, depth).join("."),
				labels,
				...(locale != null ? { locale } : {}),
			};

			found.set(JSON.stringify(field), field);
		}
	}

	const isTranslated = ({ path }: IssueField) => path.startsWith(`${translationsKey}.`);
	const issueFields = [...found.values()];

	return [
		...issueFields.filter((field) => isTranslated(field)),
		...issueFields.filter((field) => !isTranslated(field)),
	];
}
