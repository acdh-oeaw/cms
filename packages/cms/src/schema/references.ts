import { mapFields, mapNested } from "./field-tree.ts";
import { type Field, type Fields, isReferenceField } from "./fields.ts";
import { type RichTextMark, parseEntryLink } from "./rich-text.ts";

export interface EntryReference {
	collection: string;
	id: string;
	/** Where in the entry the reference is, e.g. `authors[0]`, or `content<callout>[3].person`. */
	path: string;
}

/**
 * Finds all references in an entry's (validated) data, including references nested in objects, arrays, blocks, and rich
 * text blocks, and links to entries - e.g. to resolve them, to check for dangling references, or to rewrite them when an entry is renamed.
 */
export function collectReferences(fields: Fields, data: unknown): Array<EntryReference> {
	const references: Array<EntryReference> = [];

	visitFields(fields, data, "", references);

	return references;
}

function visitFields(
	fields: Fields,
	data: unknown,
	prefix: string,
	references: Array<EntryReference>,
): void {
	mapFields(fields, data, (field, value, name) => {
		visitValue(field, value, prefix ? `${prefix}.${name}` : name, references);

		return value;
	});
}

function visitValue(
	field: Field,
	value: unknown,
	path: string,
	references: Array<EntryReference>,
): void {
	if (isReferenceField(field)) {
		if (typeof value === "string" && value !== "") {
			references.push({ collection: field.collection, id: value, path });
		}

		return;
	}

	let linkIndex = 0;

	mapNested(field, value, {
		field(nested, nestedValue, key) {
			visitValue(
				nested,
				nestedValue,
				typeof key === "number" ? `${path}[${String(key)}]` : `${path}.${key}`,
				references,
			);

			return nestedValue;
		},
		/** Indices count blocks in document order, which is stable enough to point an editor at a problem. */
		block({ type, block, index, item, data }) {
			if (block != null) {
				visitFields(block.storedFields, data, `${path}<${type}>[${String(index)}]`, references);
			}

			return item;
		},
		text(node) {
			for (const mark of (node.marks ?? []) as Array<RichTextMark>) {
				const link = mark.type === "link" ? parseEntryLink(mark.attrs?.href) : undefined;

				if (link != null) {
					references.push({
						collection: link.collection,
						id: link.id,
						path: `${path}<link>[${String(linkIndex)}]`,
					});
					linkIndex++;
				}
			}

			return node;
		},
	});
}
