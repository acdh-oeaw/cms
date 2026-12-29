import { type DiffPart, diffItems } from "../schema/diff.ts";
import {
	type Field,
	type Fields,
	type MultiSelectField,
	type ObjectField,
	type ReferenceField,
	type SelectField,
	translationsKey,
} from "../schema/fields.ts";
import { isEqual } from "../schema/is-equal.ts";
import { isRecord } from "../schema/is-record.ts";
import {
	type RichTextDocument,
	type RichTextMark,
	type RichTextNode,
	getVisibleNodes,
	isTextNode,
	parseEntryLink,
} from "../schema/rich-text.ts";
import type { Option } from "./options.ts";

/** To show values without editing them, e.g. what changed. */

type ReferenceOptions = Readonly<Record<string, ReadonlyArray<Option>>>;

export interface FieldValue {
	/** Unique among the values. */
	name: string;
	field: Field;
	value: unknown;
	/** Only for the translations of a section, whose `field` has all translated fields. Show the language as label. */
	locale?: string;
}

/** The fields which have a value, e.g. of an object, a section, or a block in rich text. */
export function getFieldValues(fields: Fields, data: unknown): Array<FieldValue> {
	const values = isRecord(data) ? data : {};

	return Object.entries(fields).flatMap(([name, field]): Array<FieldValue> => {
		const value = values[name];

		if (value == null || value === "") {
			return [];
		}

		if (name === translationsKey && field.kind === "object") {
			return getFieldValues((field as ObjectField).fields, value).map((translation) => {
				return {
					...translation,
					name: `${name}.${translation.name}`,
					locale: translation.name,
				};
			});
		}

		return [{ name, field, value }];
	});
}

/** The value of a field which is a single text, i.e. not of rich text, objects, lists, or sections. */
export function getValueText(
	field: Field,
	value: unknown,
	referenceOptions: ReferenceOptions,
): string {
	switch (field.kind) {
		case "image":
		case "reference": {
			const options = referenceOptions[(field as ReferenceField).collection];

			return options?.find(({ id }) => id === value)?.label ?? String(value);
		}

		case "select": {
			const { options } = field as SelectField;

			return options.find((option) => option.value === value)?.label ?? String(value);
		}

		case "multiSelect": {
			return (field as MultiSelectField).options
				.filter((option) => (value as Array<string>).includes(option.value))
				.map((option) => option.label)
				.join(", ");
		}

		case "boolean": {
			return value === true ? "Yes" : "No";
		}

		default: {
			return String(value);
		}
	}
}

/** Links would leave the editor, and those to entries have no url there, so they are only underlined. */
export function removeLinks(nodes: ReadonlyArray<RichTextNode>): Array<RichTextNode> {
	return nodes.map((node) => {
		if (isTextNode(node)) {
			return node.marks != null
				? {
						...node,
						marks: node.marks.map((mark) => (mark.type === "link" ? { type: "underline" } : mark)),
					}
				: node;
		}

		return node.content != null ? { ...node, content: removeLinks(node.content) } : node;
	});
}

function getLink(node: RichTextNode | undefined): RichTextMark | undefined {
	return node != null && isTextNode(node)
		? node.marks?.find((mark) => mark.type === "link")
		: undefined;
}

/** The url, or the title of the entry it leads to. */
function getLinkTarget({ attrs }: RichTextMark, referenceOptions: ReferenceOptions): string {
	const link = parseEntryLink(attrs?.href);

	if (link == null) {
		return String(attrs?.href);
	}

	const { collection, id, hash } = link;
	const label = referenceOptions[collection]?.find((option) => option.id === id)?.label;

	return `${label ?? `${collection}/${id}`}${hash != null ? `#${hash}` : ""}`;
}

function showLinkTargets(
	nodes: ReadonlyArray<RichTextNode>,
	referenceOptions: ReferenceOptions,
): Array<RichTextNode> {
	return nodes.flatMap((node, index): Array<RichTextNode> => {
		if (!isTextNode(node)) {
			return [
				node.content != null
					? { ...node, content: showLinkTargets(node.content, referenceOptions) }
					: node,
			];
		}

		const link = getLink(node);

		/** The text of a link can have several parts, e.g. if some of it is bold. */
		return link == null || isEqual(link, getLink(nodes[index + 1]))
			? [node]
			: [node, { type: "text", text: ` (${getLinkTarget(link, referenceOptions)})` }];
	});
}

/** Compares the paragraphs, and blocks. Adds the target after links, since it can be the only thing which changed. */
export function diffRichText(
	before: RichTextDocument,
	after: RichTextDocument,
	referenceOptions: ReferenceOptions,
): Array<DiffPart<RichTextNode>> {
	return diffItems(
		showLinkTargets(getVisibleNodes(before), referenceOptions),
		showLinkTargets(getVisibleNodes(after), referenceOptions),
		isEqual,
	);
}
