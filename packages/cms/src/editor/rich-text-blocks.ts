import type { Block } from "../schema/fields.ts";
import { extractText } from "../shared/text.ts";
import { type IssuesByPath, type Path, groupIssues, setIn, validate } from "./form.ts";

/**
 * Editing the custom blocks in rich text, without any ui, and for any framework. The values of their fields are the
 * attributes of a node, rather than part of the data of the form.
 */

type Attributes = Readonly<Record<string, unknown>>;

/** With paths in the block, since the ones in the whole document cannot be mapped back to a node. */
export function getBlockIssues(block: Block, attributes: Attributes): IssuesByPath {
	return groupIssues(validate(block.schema, attributes));
}

/**
 * What to pass to tiptap's `updateAttributes()` after a change. That merges attributes, so optional fields which were
 * cleared, i.e. are not part of the value anymore, are reset.
 */
export function getBlockAttributes(block: Block, value: unknown): Record<string, unknown> {
	return {
		...Object.fromEntries(Object.keys(block.fields).map((name) => [name, undefined])),
		...(value as Attributes),
	};
}

/** Like `getBlockAttributes()`, for a change of the value at `path`. */
export function setBlockValue(
	block: Block,
	attributes: Attributes,
	path: Path,
	value: unknown,
): Record<string, unknown> {
	return getBlockAttributes(block, setIn(attributes, path, value));
}

/** The first text in a block, e.g. the label of a button, or the start of a footnote. Empty without any. */
export function getBlockText(block: Block, attributes: Attributes): string {
	return extractText(block.fields, attributes).split("\n")[0]!;
}
