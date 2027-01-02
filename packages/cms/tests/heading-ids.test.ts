import { expect, expectTypeOf, test } from "bun:test";

import { addHeadingIds } from "../src/schema/heading-ids.ts";
import type { RichTextDocument } from "../src/schema/index.ts";

function heading(level: number, text: string, id?: string) {
	return {
		type: "heading",
		attrs: { level, ...(id != null ? { id } : {}) },
		content: text !== "" ? [{ type: "text", text }] : [],
	};
}

function doc(...content: Array<object>): RichTextDocument {
	return { type: "doc", content } as RichTextDocument;
}

test("adds ids to headings, and returns them nested by level", () => {
	const value = doc(heading(2, "A"), heading(4, "B"), heading(3, "C"), heading(2, "D"));
	const copy = structuredClone(value);
	const result = addHeadingIds(value);

	expect(result.value).toEqual(
		doc(heading(2, "A", "a"), heading(4, "B", "b"), heading(3, "C", "c"), heading(2, "D", "d")),
	);
	expect(result.headings).toEqual([
		{
			id: "a",
			level: 2,
			text: "A",
			children: [
				{ id: "b", level: 4, text: "B", children: [] },
				{ id: "c", level: 3, text: "C", children: [] },
			],
		},
		{ id: "d", level: 2, text: "D", children: [] },
	]);
	expect(value).toEqual(copy);

	expectTypeOf(result.value).toEqualTypeOf<RichTextDocument>();
});

test.each([
	["Öffentliche Räume & C++ – 1.2", "öffentliche-räume--c--12"],
	["snake_case, kebab-case", "snake_case-kebab-case"],
	["日本語", "日本語"],
	["…", "section"],
])("creates the same ids as github for %p", (text, id) => {
	expect(addHeadingIds(doc(heading(2, text))).headings[0]!.id).toBe(id);
});

test("creates unique ids, also when a heading has the id of a repeated one", () => {
	const { headings } = addHeadingIds(
		doc(heading(2, "A"), heading(2, "A 1"), heading(2, "A"), heading(2, "A")),
	);

	expect(headings.map(({ id }) => id)).toEqual(["a", "a-1", "a-2", "a-3"]);
});

test("includes formatted text, and line breaks, and leaves out headings without text", () => {
	const { value, headings } = addHeadingIds(
		doc(heading(2, ""), {
			type: "heading",
			attrs: { level: 2 },
			content: [
				{ type: "text", text: "A" },
				{ type: "hardBreak" },
				{ type: "text", text: "b", marks: [{ type: "bold" }] },
				{ type: "footnote", attrs: { text: "Note" } },
			],
		}),
	);

	expect(headings).toEqual([{ id: "a-b", level: 2, text: "A b", children: [] }]);
	expect(value.content[0]).toEqual(heading(2, "") as never);
});

test("has unique ids across sections, and rich text in custom blocks", () => {
	const { value, headings } = addHeadingIds([
		{ type: "text", data: { content: doc(heading(2, "A")) } },
		{ type: "heading", data: { title: "A section of the same name." } },
		{
			type: "text",
			data: { content: doc({ type: "box", attrs: { text: doc(heading(3, "A")) } }) },
		},
	]);

	expect(value).toEqual([
		{ type: "text", data: { content: doc(heading(2, "A", "a")) } },
		{ type: "heading", data: { title: "A section of the same name." } },
		{
			type: "text",
			data: { content: doc({ type: "box", attrs: { text: doc(heading(3, "A", "a-1")) } }) },
		},
	]);
	expect(headings).toMatchObject([{ id: "a", children: [{ id: "a-1" }] }]);
});
