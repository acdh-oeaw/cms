import { expect, expectTypeOf, test } from "bun:test";

import { type RichTextDocument, block, fields } from "../src/schema/index.ts";
import { numberBlocks } from "../src/schema/number-blocks.ts";

const footnote = block({ label: "Footnote", fields: { text: fields.text({ label: "Text" }) } });

function note(text: string, number?: number) {
	return { type: "footnote", attrs: { text, ...(number != null ? { number } : {}) } };
}

function doc(...content: Array<object>): RichTextDocument {
	return { type: "doc", content: [{ type: "paragraph", content }] } as RichTextDocument;
}

test("numbers blocks in reading order, and returns them", () => {
	const value = doc({ type: "text", text: "A" }, note("a"), { type: "hardBreak" }, note("b"));
	const copy = structuredClone(value);
	const result = numberBlocks(value, { footnote });

	expect(result.value).toEqual(
		doc({ type: "text", text: "A" }, note("a", 1), { type: "hardBreak" }, note("b", 2)),
	);
	expect(result.blocks).toEqual([
		{ text: "a", number: 1 },
		{ text: "b", number: 2 },
	]);
	expect(value).toEqual(copy);

	expectTypeOf(result.value).toEqualTypeOf<RichTextDocument>();
	expectTypeOf(result.blocks[0]!.text).toEqualTypeOf<string>();
	expectTypeOf(result.blocks[0]!.number).toEqualTypeOf<number>();
});

test("numbers across sections, and rich text in other blocks", () => {
	const sections = [
		{ type: "text", data: { title: undefined, content: doc(note("a")) } },
		{ type: "footnote", data: { text: "A section of the same name." } },
		{ type: "text", data: { content: doc({ type: "callout", attrs: { text: doc(note("b")) } }) } },
	];

	const result = numberBlocks(sections, { footnote });

	expect(result.value).toEqual([
		{ type: "text", data: { title: undefined, content: doc(note("a", 1)) } },
		sections[1]!,
		{
			type: "text",
			data: { content: doc({ type: "callout", attrs: { text: doc(note("b", 2)) } }) },
		},
	]);
	expect(result.blocks.map((block) => block.text)).toEqual(["a", "b"]);
});

test("returns no blocks when there are none", () => {
	const value = doc({ type: "text", text: "A" });

	expect(numberBlocks(value, { footnote })).toEqual({ value, blocks: [] });
	expect(numberBlocks(undefined, { footnote })).toEqual({ value: undefined, blocks: [] });
});
