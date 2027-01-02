import { describe, expect, expectTypeOf, test, setSystemTime } from "bun:test";

import * as v from "valibot";

import {
	type InferEntry,
	type RichTextDocument,
	block,
	collection,
	defineConfig,
	fields,
	forEachField,
	optional,
	readOnly,
} from "../src/schema/index.ts";
import type { BlocksValue } from "../src/schema/fields.ts";
import { hasRichTextContent } from "../src/schema/rich-text.ts";

describe("fields", () => {
	test("text trims, and applies additional validation", () => {
		const field = fields.text({ label: "Title", validation: [v.minLength(1)] });

		expect(v.parse(field.schema, "  Title  ")).toBe("Title");
		expect(v.is(field.schema, "   ")).toBe(false);
	});

	test("optional fields accept a missing value, and have no default value", () => {
		const field = optional(fields.email({ label: "Email" }));

		expect(field.optional).toBe(true);
		expect(field.kind).toBe("email");
		expect(field.defaultValue()).toBeUndefined();
		expect(v.is(field.schema, undefined)).toBe(true);
		expect(v.is(field.schema, "not an email")).toBe(false);
	});

	test("fields start with their default value, also optional ones", () => {
		const options = [{ value: "a", label: "A" }] as const;
		let count = 0;

		expect(fields.text({ label: "Version", defaultValue: "1.0.0" }).defaultValue()).toBe("1.0.0");
		expect(fields.number({ label: "Position", defaultValue: 50 }).defaultValue()).toBe(50);
		expect(
			fields.multiSelect({ label: "Tags", options, defaultValue: ["a"] }).defaultValue(),
		).toEqual(["a"]);

		const counter = fields.number({ label: "Count", defaultValue: () => (count += 1) });
		expect([counter.defaultValue(), counter.defaultValue()]).toEqual([1, 2]);

		expect(optional(fields.number({ label: "A", defaultValue: 0 })).defaultValue()).toBe(0);
		expect(optional(fields.number({ label: "A" })).defaultValue()).toBeUndefined();
		expect(optional(fields.boolean({ label: "A" })).defaultValue()).toBeUndefined();
		expect(optional(fields.select({ label: "A", options })).defaultValue()).toBeUndefined();
		expect(optional(fields.select({ label: "A", options, defaultValue: "a" })).defaultValue()).toBe(
			"a",
		);
	});

	test("read-only fields cannot have a default which may be another one on the server", () => {
		const id = fields.text({ label: "Id", defaultValue: () => crypto.randomUUID() });
		const date = fields.date({ label: "Date", defaultValue: "today" });

		for (const field of [id, date, optional(date), fields.object({ label: "A", fields: { id } })]) {
			expect(() => readOnly(field)).toThrow(`The read-only field "${field.label}"`);
		}

		const version = readOnly(fields.text({ label: "Version", defaultValue: "1.0.0" }));
		expect(version.defaultValue()).toBe("1.0.0");
		/** Starts without a value. */
		const object = optional(fields.object({ label: "A", fields: { id } }));
		expect(readOnly(object).defaultValue()).toBeUndefined();
	});

	test("a select without a default value has to be filled in", () => {
		const field = fields.select({ label: "A", options: [{ value: "a", label: "A" }] });

		expect(v.is(field.schema, field.defaultValue())).toBe(false);
	});

	test("today is the current day in the local timezone", () => {
		const field = fields.date({ label: "Date", defaultValue: "today" });

		setSystemTime(new Date(2026, 0, 5, 0, 30));
		expect(field.defaultValue()).toBe("2026-01-05");
		setSystemTime(new Date(2026, 0, 5, 23, 30));
		expect(field.defaultValue()).toBe("2026-01-05");
		setSystemTime();
	});

	test("date only accepts iso dates", () => {
		const field = fields.date({ label: "Date" });

		expect(v.is(field.schema, "2026-10-09")).toBe(true);
		expect(v.is(field.schema, "09.10.2026")).toBe(false);
	});

	test("multi select rejects unknown values and duplicates", () => {
		const field = fields.multiSelect({
			label: "Tags",
			options: [
				{ value: "a", label: "A" },
				{ value: "b", label: "B" },
			],
		});

		expect(v.is(field.schema, ["a", "b"])).toBe(true);
		expect(v.is(field.schema, ["a", "c"])).toBe(false);
		expect(v.is(field.schema, ["a", "a"])).toBe(false);
	});

	test("references only accept valid entry ids", () => {
		const field = fields.reference({ label: "Author", collection: "people" });

		expect(v.is(field.schema, "jane-doe")).toBe(true);
		expect(v.is(field.schema, "../jane-doe")).toBe(false);
		expect(v.is(field.schema, "Jane Doe")).toBe(false);
	});

	test("blocks are stored as `type` and `data`", () => {
		const field = fields.blocks({
			label: "Sections",
			blocks: {
				quote: block({ label: "Quote", fields: { text: fields.text({ label: "Text" }) } }),
			},
		});

		expect(v.is(field.schema, [{ type: "quote", data: { text: "Hello" } }])).toBe(true);
		expect(v.is(field.schema, [{ type: "unknown", data: {} }])).toBe(false);
		expect(v.is(field.schema, [{ type: "quote", data: { text: 1 } }])).toBe(false);
	});
});

function doc(...content: Array<unknown>) {
	return { type: "doc", content };
}

function paragraph(...content: Array<unknown>) {
	return { type: "paragraph", content };
}

function heading(level: number) {
	return doc({ type: "heading", attrs: { level }, content: [{ type: "text", text: "x" }] });
}

function link(href: string) {
	return doc(paragraph({ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }));
}

describe("rich text", () => {
	const field = fields.richText({
		label: "Content",
		marks: ["bold", "link"],
		nodes: ["heading", "bulletList"],
		blocks: {
			callout: block({ label: "Callout", fields: { text: fields.text({ label: "Text" }) } }),
		},
	});

	test("accepts allowed nodes, marks, and blocks", () => {
		const value = doc(
			{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Heading" }] },
			paragraph(
				{ type: "text", text: "bold", marks: [{ type: "bold" }] },
				{ type: "hardBreak" },
				{
					type: "text",
					text: "link",
					marks: [{ type: "link", attrs: { href: "https://example.org" } }],
				},
			),
			{
				type: "bulletList",
				content: [{ type: "listItem", content: [paragraph({ type: "text", text: "item" })] }],
			},
			{ type: "callout", attrs: { text: "Note" } },
		);

		expect(v.safeParse(field.schema, value).issues).toBeUndefined();
	});

	test("the default value is valid", () => {
		expect(v.is(field.schema, field.defaultValue())).toBe(true);
	});

	test("inline blocks are only allowed within text", () => {
		const button = block({
			label: "Button",
			fields: { label: fields.text({ label: "Label", validation: [v.minLength(1)] }) },
		});
		const field = fields.richText({
			label: "Content",
			nodes: ["heading", "codeBlock"],
			inlineBlocks: { button },
		});
		const node = { type: "button", attrs: { label: "More" } };

		expect(
			v.parse(
				field.schema,
				doc(paragraph({ type: "text", text: "Read " }, { ...node, marks: [{ type: "bold" }] }), {
					type: "heading",
					attrs: { level: 2 },
					content: [node],
				}),
			),
		).toEqual(
			doc(paragraph({ type: "text", text: "Read " }, node), {
				type: "heading",
				attrs: { level: 2 },
				content: [node],
			}) as RichTextDocument,
		);
		expect(hasRichTextContent(doc(paragraph(node)) as RichTextDocument)).toBe(true);

		expect(v.is(field.schema, doc(node))).toBe(false);
		expect(v.is(field.schema, doc({ type: "codeBlock", content: [node] }))).toBe(false);
		expect(v.is(field.schema, doc(paragraph({ type: "button", attrs: { label: "" } })))).toBe(
			false,
		);
	});

	test("names of blocks must be unique", () => {
		const note = block({ label: "Note", fields: {} });

		expect(() => fields.richText({ label: "Content", inlineBlocks: { hardBreak: note } })).toThrow(
			"must not use the name of a built-in node",
		);
		expect(() =>
			fields.richText({ label: "Content", blocks: { note }, inlineBlocks: { note } }),
		).toThrow("must not be both a block and an inline block");
	});

	test("blocks apply additional validation, which knows the type of the sections", () => {
		const note = block({ label: "Note", fields: { text: fields.text({ label: "Text" }) } });
		const link = block({ label: "Link", fields: { href: fields.url({ label: "Url" }) } });
		const field = fields.blocks({
			label: "Sections",
			blocks: { note, link },
			validation: [
				v.minLength(1),
				v.check((sections: BlocksValue<{ note: typeof note; link: typeof link }>) =>
					sections.every((section) => section.type !== "note" || section.data.text !== ""),
				),
			],
		});

		expect(v.is(field.schema, [])).toBe(false);
		expect(v.is(field.schema, [{ id: "a", type: "note", data: { text: "" } }])).toBe(false);
		expect(v.is(field.schema, [{ id: "a", type: "note", data: { text: "A" } }])).toBe(true);

		fields.blocks({
			label: "Sections",
			blocks: { note },
			// @ts-expect-error The value is not a string.
			validation: [v.email()],
		});

		fields.blocks({
			label: "Sections",
			blocks: { note },
			validation: [
				v.minLength(1),
				v.check((sections) => sections.some((section) => section.type === "note")),
				// @ts-expect-error The data is not known without an annotation.
				v.check((sections) => sections.every((section) => section.data.doesNotExist !== "")),
				v.check((sections: BlocksValue<{ note: typeof note }>) =>
					// @ts-expect-error The block does not have this field.
					sections.every((section) => section.data.doesNotExist !== ""),
				),
			],
		});
	});

	test("applies additional validation", () => {
		const field = fields.richText({
			label: "Content",
			nodes: ["bulletList", "horizontalRule"],
			blocks: { figure: block({ label: "Figure", fields: {} }) },
			validation: [v.check(hasRichTextContent, "Must not be empty.")],
		});
		const text = { type: "text", text: "x" };
		const list = (...content: Array<object>) => {
			return { type: "bulletList", content: [{ type: "listItem", content }] };
		};

		for (const value of [
			doc(paragraph(text)),
			doc(paragraph(), list(paragraph(text))),
			doc({ type: "figure", attrs: {} }),
		]) {
			expect(v.is(field.schema, value)).toBe(true);
		}

		for (const value of [
			field.defaultValue(),
			doc(),
			doc(paragraph({ type: "text", text: " " }, { type: "hardBreak" })),
			doc(list(paragraph()), { type: "horizontalRule" }),
		]) {
			const result = v.safeParse(field.schema, value);

			expect(result.issues?.map((issue) => issue.message)).toEqual(["Must not be empty."]);
		}

		/** The structure is still validated. */
		expect(v.is(field.schema, doc({ type: "blockquote", content: [paragraph(text)] }))).toBe(false);
		expect(v.is(optional(field).schema, undefined)).toBe(true);
	});

	test("rejects nodes and marks which are not enabled", () => {
		expect(v.is(field.schema, doc({ type: "blockquote", content: [paragraph()] }))).toBe(false);
		expect(
			v.is(field.schema, doc(paragraph({ type: "text", text: "x", marks: [{ type: "italic" }] }))),
		).toBe(false);
	});

	test("rejects invalid nesting", () => {
		expect(v.is(field.schema, doc({ type: "text", text: "top-level text" }))).toBe(false);
		expect(v.is(field.schema, doc({ type: "bulletList", content: [paragraph()] }))).toBe(false);
		expect(v.is(field.schema, doc({ type: "bulletList", content: [] }))).toBe(false);
		expect(v.is(field.schema, doc(paragraph(paragraph())))).toBe(false);
	});

	test("rejects heading levels which are not enabled", () => {
		expect(v.is(field.schema, heading(2))).toBe(true);
		expect(v.is(field.schema, heading(1))).toBe(false);
	});

	test("rejects unsafe link urls", () => {
		expect(v.is(field.schema, link("/news"))).toBe(true);
		expect(v.is(field.schema, link("mailto:info@example.org"))).toBe(true);
		expect(v.is(field.schema, link("javascript:alert(1)"))).toBe(false);
		expect(v.is(field.schema, link("//example.org"))).toBe(false);
	});

	test("validates block attributes with the block's fields", () => {
		expect(v.is(field.schema, doc({ type: "callout", attrs: {} }))).toBe(false);
	});

	test("strips unknown attributes", () => {
		const value = doc(
			paragraph({
				type: "text",
				text: "x",
				marks: [{ type: "link", attrs: { href: "/news", target: "_blank", class: null } }],
			}),
		);

		expect(v.parse(field.schema, value)).toEqual(
			doc(
				paragraph({ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "/news" } }] }),
			) as RichTextDocument,
		);
	});

	test("rejects blocks named like built-in nodes", () => {
		expect(() =>
			fields.richText({
				label: "Content",
				blocks: { paragraph: block({ label: "Paragraph", fields: {} }) },
			}),
		).toThrow(/built-in node/);
	});
});

describe("config", () => {
	const people = collection({
		label: "People",
		path: "content/people",
		slug: { from: "name" },
		fields: { name: fields.text({ label: "Name" }) },
	});

	test("rejects overlapping paths", () => {
		expect(() =>
			defineConfig({
				collections: { people, nested: { ...people, path: "content/people/nested" } },
			}),
		).toThrow(/overlaps/);
	});

	test("rejects paths outside of the content directory", () => {
		expect(() =>
			defineConfig({ collections: { people: { ...people, path: "src/people" } } }),
		).toThrow(/below "content\/"/);
	});

	test("rejects references to unknown collections", () => {
		const news = collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title" }),
				authors: fields.array(fields.reference({ label: "Author", collection: "authors" }), {
					label: "Authors",
				}),
			},
		});

		expect(() => defineConfig({ collections: { news, people } })).toThrow(
			/"news\.authors\[\]" references unknown collection "authors"/,
		);
	});

	test("visits nested fields", () => {
		const paths: Array<string> = [];

		forEachField(
			{
				meta: fields.object({ label: "Meta", fields: { title: fields.text({ label: "Title" }) } }),
				content: fields.richText({
					label: "Content",
					blocks: {
						callout: block({ label: "Callout", fields: { text: fields.text({ label: "Text" }) } }),
					},
				}),
			},
			(_field, path) => {
				paths.push(path);
			},
		);

		expect(paths).toEqual(["meta", "meta.title", "content", "content<callout>.text"]);
	});

	test("default values contain every field which is not optional", () => {
		const item = collection({
			label: "Items",
			path: "content/items",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title" }),
				subtitle: optional(fields.text({ label: "Subtitle" })),
				featured: fields.boolean({ label: "Featured" }),
			},
		});

		expect(item.defaultValue()).toEqual({ title: "", featured: false });
	});

	test("infers entry types", () => {
		const news = collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title" }),
				subtitle: optional(fields.text({ label: "Subtitle" })),
				tags: fields.multiSelect({
					label: "Tags",
					options: [
						{ value: "event", label: "Event" },
						{ value: "call", label: "Call" },
					],
				}),
				authors: fields.array(fields.reference({ label: "Author", collection: "people" }), {
					label: "Authors",
				}),
				content: fields.richText({ label: "Content" }),
			},
		});

		expectTypeOf<InferEntry<typeof news>>().toEqualTypeOf<{
			title: string;
			subtitle?: string | undefined;
			tags: Array<"call" | "event">;
			authors: Array<string>;
			content: RichTextDocument;
		}>();
	});
});

test("only allows text in tables", () => {
	const field = fields.richText({ label: "Content", nodes: ["table", "bulletList"] });
	const paragraph = { type: "paragraph", content: [{ type: "text", text: "A" }] };
	const table = (content: Array<unknown>) => {
		return {
			type: "doc",
			content: [
				{
					type: "table",
					content: [
						{
							type: "tableRow",
							content: [{ type: "tableCell", attrs: { colspan: 1 }, content }],
						},
					],
				},
			],
		};
	};
	const list = { type: "bulletList", content: [{ type: "listItem", content: [paragraph] }] };

	/** Attributes which the editor adds are not stored. */
	expect(JSON.stringify(v.parse(field.schema, table([paragraph])))).not.toContain("colspan");
	expect(v.is(field.schema, table([list]))).toBe(false);
	expect(v.is(field.schema, table([]))).toBe(false);
	expect(v.is(fields.richText({ label: "Content" }).schema, table([paragraph]))).toBe(false);
	expect(() =>
		fields.richText({ label: "Content", blocks: { table: block({ label: "Table", fields: {} }) } }),
	).toThrow("built-in node");
});
