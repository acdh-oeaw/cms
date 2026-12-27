import type {
	ArrayField,
	Block,
	BlocksField,
	Field,
	Fields,
	ObjectField,
	TranslatedBlock,
} from "./fields.ts";
import { isRecord } from "./is-record.ts";
import { type RichTextField, getCustomNodes } from "./rich-text.ts";

/**
 * The one place which knows how fields are nested - in objects, arrays, blocks, and rich text blocks - and where the
 * data of each is. A new kind of field with others in it is added here. Safe to import in the browser.
 */

function getBlocks(field: Field): Readonly<Record<string, Block | TranslatedBlock>> {
	return field.kind === "richText"
		? getCustomNodes(field as RichTextField)
		: (field as BlocksField).blocks;
}

/**
 * Visits every field, including the fields nested in objects, arrays, blocks, and rich text blocks. The field path uses
 * `[]` for array items, and `<block>` for the fields of a block.
 */
export function forEachField(
	fields: Fields,
	visit: (field: Field, path: string) => void,
	prefix = "",
): void {
	for (const [name, field] of Object.entries(fields)) {
		visitField(field, prefix ? `${prefix}.${name}` : name, visit);
	}
}

function visitField(field: Field, path: string, visit: (field: Field, path: string) => void): void {
	visit(field, path);

	switch (field.kind) {
		case "object": {
			forEachField((field as ObjectField).fields, visit, path);
			break;
		}

		case "array": {
			visitField((field as ArrayField).item, `${path}[]`, visit);
			break;
		}

		case "blocks":
		case "richText": {
			for (const [type, block] of Object.entries(getBlocks(field))) {
				forEachField(block.storedFields, visit, `${path}<${type}>`);
			}
			break;
		}
	}
}

export interface BlockItem {
	/** A section has its field values in `data`, and an id. A block in rich text has them in `attrs`. */
	kind: "node" | "section";
	type: string;
	/** `undefined` if the field has no such block, since data may not have been validated. */
	block: Block | TranslatedBlock | undefined;
	/** The position in the list of sections, or among all blocks of a rich text, in reading order. */
	index: number;
	/** As stored, i.e. what is replaced. */
	item: Record<string, unknown>;
	/** The field values. */
	data: unknown;
}

/** Each function returns what the value is replaced with - which may be the same value, to only read it. */
export interface NestedMapper {
	/** A field of an object, by name, or an item of an array, by index. */
	field: (field: Field, value: unknown, key: number | string) => unknown;
	/** A section, or a block in rich text. */
	block: (item: BlockItem) => unknown;
	/** A text node in rich text, e.g. to read its links. */
	text?: (node: Record<string, unknown>) => unknown;
}

/** Returns a copy of `data` - which may not have been validated - with the values of all fields which have one replaced. */
export function mapFields(
	fields: Fields,
	data: unknown,
	map: (field: Field, value: unknown, name: string) => unknown,
): unknown {
	if (!isRecord(data)) {
		return data;
	}

	const result = { ...data };

	for (const [name, field] of Object.entries(fields)) {
		if (Object.hasOwn(result, name) && result[name] != null) {
			result[name] = map(field, result[name], name);
		}
	}

	return result;
}

/** Replaces what is directly nested in the value of a field. To go deeper, call it again for each. */
export function mapNested(field: Field, value: unknown, mapper: NestedMapper): unknown {
	switch (field.kind) {
		case "object": {
			return mapFields((field as ObjectField).fields, value, mapper.field);
		}

		case "array": {
			return Array.isArray(value)
				? value.map((item, index) => mapper.field((field as ArrayField).item, item, index))
				: value;
		}

		case "blocks": {
			const blocks = getBlocks(field);

			return Array.isArray(value)
				? value.map((item: unknown, index) => {
						if (!isRecord(item) || typeof item.type !== "string") {
							return item;
						}

						const { type, data } = item;
						const block = Object.hasOwn(blocks, type) ? blocks[type] : undefined;

						return mapper.block({ kind: "section", type, block, index, item, data });
					})
				: value;
		}

		case "richText": {
			return mapNodes(getBlocks(field), value, mapper);
		}

		default: {
			return value;
		}
	}
}

function mapNodes(
	blocks: Readonly<Record<string, Block | TranslatedBlock>>,
	document: unknown,
	mapper: NestedMapper,
): unknown {
	let count = 0;

	function mapNode(node: unknown): unknown {
		if (!isRecord(node)) {
			return node;
		}

		const { type } = node;

		if (type === "text") {
			return mapper.text?.(node) ?? node;
		}

		let result: unknown = node;

		if (typeof type === "string" && Object.hasOwn(blocks, type)) {
			result = mapper.block({
				kind: "node",
				type,
				block: blocks[type],
				index: count,
				item: node,
				data: node.attrs,
			});
			count++;
		}

		return isRecord(result) && Array.isArray(result.content)
			? { ...result, content: result.content.map(mapNode) }
			: result;
	}

	return mapNode(document);
}
