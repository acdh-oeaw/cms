import type * as v from "valibot";

import type { Block } from "./fields.ts";

type NumberedBlocks = Readonly<Record<string, Block>>;

/** The field values of a block, i.e. the props of its component, with its number. */
export type NumberedBlock<TBlocks extends NumberedBlocks = NumberedBlocks> = {
	[TName in keyof TBlocks]: v.InferOutput<TBlocks[TName]["schema"]> & { number: number };
}[keyof TBlocks];

/**
 * Numbers blocks, or inline blocks, of rich text in reading order, starting at 1 - e.g. footnotes. The number is added to
 * a copy of the value, where the component of the block receives it as the prop `number`.
 *
 * Takes the value of a rich text field, or anything which contains some, e.g. all sections of a page, which are then
 * numbered together. Includes rich text in other blocks, but not in the numbered blocks themselves.
 */
export function numberBlocks<TValue, const TBlocks extends NumberedBlocks>(
	value: TValue,
	/** The blocks to number, by the name they have in the field. */
	blocks: TBlocks,
): { value: TValue; blocks: Array<NumberedBlock<TBlocks>> } {
	const numbered: Array<NumberedBlock<TBlocks>> = [];

	function visit(value: unknown): unknown {
		if (Array.isArray(value)) {
			return value.map(visit);
		}

		if (typeof value !== "object" || value == null) {
			return value;
		}

		/** Only rich text nodes have `attrs`: sections of a `blocks` field have `data`. */
		if (
			"type" in value &&
			typeof value.type === "string" &&
			"attrs" in value &&
			Object.hasOwn(blocks, value.type)
		) {
			const attrs = { ...(value.attrs as object), number: numbered.length + 1 };
			numbered.push(attrs as NumberedBlock<TBlocks>);

			return { ...value, attrs };
		}

		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item)]));
	}

	return { value: visit(value) as TValue, blocks: numbered };
}
