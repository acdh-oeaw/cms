import { mapFields, mapNested } from "../schema/field-tree.ts";
import type { Field, Fields } from "../schema/fields.ts";
import { isRecord } from "../schema/is-record.ts";
import {
	type RichTextBlocks,
	type RichTextField,
	type RichTextNode,
	getCustomNodes,
} from "../schema/rich-text.ts";

/**
 * Collects the human-readable text of an entry, guided by its fields: text, textarea, and rich text - including the
 * text fields of rich text blocks - in objects, arrays, and blocks. Skips everything else, e.g. urls, dates, or the ids
 * of referenced entries, which would only add noise to a search index.
 */
export function extractText(
	fields: Fields,
	data: unknown,
	options: {
		/** Names of text fields which hold no prose, e.g. urls or anchors - skipped at any depth. */
		skip?: ReadonlyArray<string>;
	} = {},
): string {
	const parts: Array<string> = [];

	collectFields(fields, data, { parts, skip: new Set(options.skip) });

	return parts.join("\n");
}

interface Context {
	parts: Array<string>;
	skip: ReadonlySet<string>;
}

function collectFields(fields: Fields, data: unknown, context: Context): void {
	mapFields(fields, data, (field, value, name) => {
		if (!context.skip.has(name)) {
			collectField(field, value, context);
		}

		return value;
	});
}

function collectField(field: Field, value: unknown, context: Context): void {
	switch (field.kind) {
		case "text":
		case "textarea": {
			if (typeof value === "string" && value.trim() !== "") {
				context.parts.push(value.trim());
			}
			break;
		}

		/** Not with `mapNested()`, since the text of a paragraph belongs together. */
		case "richText": {
			if (isRecord(value) && Array.isArray(value.content)) {
				collectNodes(
					value.content as Array<RichTextNode>,
					getCustomNodes(field as RichTextField),
					context,
				);
			}
			break;
		}

		default: {
			mapNested(field, value, {
				field(nested, nestedValue, key) {
					if (typeof key === "number" || !context.skip.has(key)) {
						collectField(nested, nestedValue, context);
					}

					return nestedValue;
				},
				block({ block, item, data }) {
					if (block != null) {
						collectFields({ ...block.fields, ...block.translatedFields }, data, context);
					}

					return item;
				},
			});
		}
	}
}

/**
 * Text nodes of one block-level node are joined, so that e.g. a bold word stays part of its sentence. The text of inline
 * blocks, e.g. a footnote, comes after the sentence they are in.
 */
function collectNodes(
	nodes: ReadonlyArray<RichTextNode>,
	blocks: RichTextBlocks,
	context: Context,
): void {
	for (const node of nodes) {
		if (Object.hasOwn(blocks, node.type) && "attrs" in node) {
			collectFields(blocks[node.type]!.fields, node.attrs, context);
			continue;
		}

		if (!("content" in node) || node.content == null) {
			continue;
		}

		if (node.content.every((child) => child.type === "text" || !("content" in child))) {
			const text = node.content.map((child) => ("text" in child ? child.text : " ")).join("");

			if (text.trim() !== "") {
				context.parts.push(text.trim().replaceAll(/ {2,}/g, " "));
			}

			collectNodes(node.content, blocks, context);
		} else {
			collectNodes(node.content, blocks, context);
		}
	}
}
