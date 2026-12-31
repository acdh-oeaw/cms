import { describe, expect, test } from "bun:test";

import { getEntryLayout } from "../../src/editor/layout.ts";
import { block, collection, defineConfig, fields, singleton } from "../../src/schema/index.ts";

const title = fields.text({ label: "Title" });
const summary = fields.textarea({ label: "Summary" });
const date = fields.date({ label: "Date" });
const content = fields.richText({ label: "Content" });
const sections = fields.blocks({
	label: "Sections",
	blocks: { text: block({ label: "Text", fields: { title } }) },
});

const common = { label: "News", path: "content/news", slug: { from: "title" } } as const;
const locales = { en: { label: "English" }, de: { label: "Deutsch" } };

describe("getEntryLayout", () => {
	test("has all fields in the main area without a content field", () => {
		const news = collection({ ...common, fields: { date }, translatedFields: { title, content } });

		expect(getEntryLayout(news)).toEqual({
			main: { own: { title, content }, shared: { date } },
		});
	});

	test("has the title above the content, and other fields at the side", () => {
		const news = collection({
			...common,
			contentField: "content",
			fields: { date, content, summary, title },
		});
		const { main, side } = getEntryLayout(news);

		expect(Object.keys(main.own)).toEqual(["title", "content"]);
		expect(Object.keys(side!.own)).toEqual(["date", "summary"]);
		expect(main.shared).toEqual({});
		expect(side!.shared).toEqual({});
	});

	test("keeps translated and shared fields apart", () => {
		const { news } = defineConfig({
			locales,
			collections: {
				news: collection({
					...common,
					contentField: "sections",
					fields: { date, sections },
					translatedFields: { title, summary },
				}),
			},
		}).collections;
		const { main, side } = getEntryLayout(news);

		expect(Object.keys(main.own)).toEqual(["title"]);
		expect(Object.keys(main.shared)).toEqual(["sections"]);
		expect(Object.keys(side!.own)).toEqual(["summary"]);
		expect(Object.keys(side!.shared)).toEqual(["date"]);
	});

	test("has no side without other fields", () => {
		const news = collection({ ...common, contentField: "content", fields: { title, content } });

		expect(getEntryLayout(news).side).toBeUndefined();
	});

	test("only has the content of a singleton in the main area", () => {
		const home = singleton({
			label: "Home",
			path: "content/home",
			contentField: "content",
			fields: { title, content },
		});
		const { main, side } = getEntryLayout(home);

		expect(Object.keys(main.own)).toEqual(["content"]);
		expect(Object.keys(side!.own)).toEqual(["title"]);
	});
});

describe("contentField", () => {
	test("must be a rich text, or blocks field", () => {
		const news = collection({ ...common, contentField: "summary", fields: { title, summary } });

		expect(() => defineConfig({ collections: { news } })).toThrow(
			/"summary" of "news" must be the name of a rich text, or blocks field/,
		);
	});

	test("must exist", () => {
		// @ts-expect-error -- There is no such field.
		const news = collection({ ...common, contentField: "text", fields: { title } });

		expect(() => defineConfig({ collections: { news } })).toThrow(/"text" of "news"/);
	});
});
