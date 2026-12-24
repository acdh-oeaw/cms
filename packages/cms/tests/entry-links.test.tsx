import { describe, expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";
import * as v from "valibot";

import { RichText } from "../src/components/rich-text.tsx";
import { createReader } from "../src/reader.ts";
import {
	type RichTextDocument,
	collectReferences,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
} from "../src/schema/public.ts";
import type { ContentStorage } from "../src/storage/types.ts";
import { getRejection } from "./helpers.ts";

const content = fields.richText({
	label: "Content",
	marks: ["bold", "link"],
	linkCollections: ["news", "media"],
});

const people = collection({
	label: "People",
	path: "content/people",
	slug: { from: "name" },
	fields: { name: fields.text({ label: "Name" }) },
});

const title = fields.text({ label: "Title" });

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		people,
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { title, content },
			preview: ({ id }) => `/news/${id}`,
		}),
	},
});

const localizedConfig = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {},
			translatedFields: { title },
			preview: ({ id, locale }) => `/${locale}/news/${id}`,
		}),
	},
});

function createStorage(entries: Record<string, unknown>): ContentStorage {
	return {
		name: "memory",
		resolve: () => Promise.resolve("r1"),
		read: (_revision: string, path: string) => Promise.resolve(entries[path]),
		list: () => Promise.resolve([]),
	} as unknown as ContentStorage;
}

function link(href: string) {
	return { type: "text", text: "x", marks: [{ type: "bold" }, { type: "link", attrs: { href } }] };
}

function doc(...content: Array<object>): RichTextDocument {
	return { type: "doc", content: [{ type: "paragraph", content }] } as RichTextDocument;
}

const file = {
	alt: "",
	filename: "Report.pdf",
	contentType: "application/pdf",
	size: 1,
	storage: "repository",
	key: "report-1/abc.pdf",
};

describe("links to entries", () => {
	test("are only allowed to the collections of the field", () => {
		expect(v.is(content.schema, doc(link("entry:news/hello")))).toBe(true);
		expect(v.is(content.schema, doc(link("https://example.org")))).toBe(true);
		expect(v.is(content.schema, doc(link("entry:people/jane")))).toBe(false);
		expect(v.is(content.schema, doc(link("entry:news/Not an id")))).toBe(false);
		expect(v.is(content.schema, doc(link("entry:news")))).toBe(false);
		expect(v.is(content.schema, doc(link("entry:news/hello#a-heading")))).toBe(true);
		expect(v.is(content.schema, doc(link("entry:news/hello#a heading")))).toBe(false);
		expect(v.is(content.schema, doc(link("entry:people/jane#a-heading")))).toBe(false);
		expect(v.is(content.schema, doc(link("javascript:alert(1)")))).toBe(false);
	});

	test("need the mark, and collections with paths", () => {
		expect(() => fields.richText({ label: "Content", linkCollections: ["news"] })).toThrow(
			'needs the mark "link"',
		);

		const define = (linkCollections: Array<string>) => () => {
			const content = fields.richText({ label: "Content", marks: ["link"], linkCollections });
			const news = collection({
				label: "News",
				path: "content/news",
				slug: { from: "title" },
				fields: { title, content },
			});

			return defineConfig({ collections: { news, people } });
		};

		expect(define(["unknown"])).toThrow('links to unknown collection "unknown"');
		expect(define(["people"])).toThrow("needs a `preview`");
	});

	test("are references", () => {
		const value = doc(
			link("https://example.org"),
			link("entry:news/a#heading"),
			link("entry:media/b"),
		);

		expect(collectReferences({ content }, { content: value })).toEqual([
			{ collection: "news", id: "a", path: "content<link>[0]" },
			{ collection: "media", id: "b", path: "content<link>[1]" },
		]);
	});

	test("are resolved to paths, and become text without an entry", async () => {
		const tags: Array<string> = [];
		const reader = createReader({
			config,
			storage: createStorage({
				"content/news/a": { title: "A", content: doc() },
				"content/media/report-1": file,
			}),
			onRead: (items) => tags.push(...items),
		});

		const sections = [
			{ type: "text", data: { content: doc(link("entry:news/a"), link("entry:news/missing")) } },
			{ type: "text", data: { content: doc(link("entry:media/report-1"), link("/about")) } },
			{ type: "text", data: { content: doc(link("entry:news/a")) } },
		];

		expect(await reader.resolveLinks(sections)).toEqual([
			{
				type: "text",
				data: {
					content: doc(link("/news/a"), { type: "text", text: "x", marks: [{ type: "bold" }] }),
				},
			},
			{
				type: "text",
				data: { content: doc(link("/media/report-1/abc.pdf"), link("/about")) },
			},
			{ type: "text", data: { content: doc(link("/news/a")) } },
		]);
		/** So that pages are updated when an entry is published, or deleted, later. */
		expect(tags).toHaveLength(3);
	});

	test("keep the heading they lead to", async () => {
		const reader = createReader({
			config,
			storage: createStorage({ "content/news/a": { title: "A", content: doc() } }),
		});

		expect(
			await reader.resolveLinks(
				doc(link("entry:news/a"), link("entry:news/a#one"), link("entry:news/missing#one")),
			),
		).toEqual(
			doc(link("/news/a"), link("/news/a#one"), {
				type: "text",
				text: "x",
				marks: [{ type: "bold" }],
			}),
		);
	});

	test("are resolved in the locale of the reader", async () => {
		const reader = createReader({
			config: localizedConfig,
			storage: createStorage({
				"content/news/both": { translations: { en: { title: "A" }, de: { title: "B" } } },
				"content/news/english": { translations: { en: { title: "A" } } },
				"content/media/report-1": file,
			}),
		});
		const value = doc(
			link("entry:news/both"),
			link("entry:news/english"),
			link("entry:media/report-1"),
		);

		expect(await reader.withLocale("de").resolveLinks(value)).toEqual(
			doc(
				link("/de/news/both"),
				{ type: "text", text: "x", marks: [{ type: "bold" }] },
				link("/media/report-1/abc.pdf"),
			),
		);
		expect(String(await getRejection(reader.resolveLinks(value)))).toContain("withLocale()");
	});

	test("cannot be rendered before", () => {
		expect(() => renderToStaticMarkup(<RichText value={doc(link("entry:news/a"))} />)).toThrow(
			"resolveLinks()",
		);
	});
});
