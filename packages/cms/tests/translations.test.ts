import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { getCmsFixture } from "./translations-fixture.ts";
import { listEntrySummaries } from "../src/admin/server.ts";
import { getImageData } from "../src/media/entry.ts";
import { getContentAlternates, getContentPaths } from "../src/paths.ts";
import { ContentValidationError } from "../src/reader.ts";
import {
	type InferEntry,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
} from "../src/schema/public.ts";
import { getEntryPath } from "../src/schema/translations.ts";
import { createMemorySearchBackend } from "../src/search/memory.ts";
import { getRejection } from "./helpers.ts";

const author = { name: "Jane", email: "jane@example.org" };

const locales = { en: { label: "English" }, de: { label: "Deutsch" } };

describe("config", () => {
	const news = collection({
		label: "News",
		path: "content/news",
		slug: { from: "title" },
		fields: { date: fields.date({ label: "Date" }) },
		translatedFields: { title: fields.text({ label: "Title" }) },
	});

	test("requires locales for translated fields", () => {
		expect(() => defineConfig({ collections: { news } })).toThrow("has no `locales`");
	});

	test("rejects locale names which would break dot paths", () => {
		expect(() =>
			defineConfig({ collections: { news }, locales: { "en.GB": { label: "English" } } }),
		).toThrow('Locale "en.GB"');
	});

	test("rejects fields which are both translated and not, or clash with the translations", () => {
		const text = fields.text({ label: "Text" });
		const common = { label: "News", path: "content/news", slug: { from: "title" } } as const;

		expect(() =>
			defineConfig({
				locales,
				collections: {
					news: collection({
						...common,
						fields: { title: text },
						translatedFields: { title: text },
					}),
				},
			}),
		).toThrow("must either be translated or not");
		expect(() =>
			defineConfig({
				locales,
				collections: {
					news: collection({
						...common,
						fields: { translations: text },
						translatedFields: { title: text },
					}),
				},
			}),
		).toThrow("clashes");
	});

	test("checks references in translated fields", () => {
		expect(() =>
			defineConfig({
				locales,
				collections: {
					news: collection({
						label: "News",
						path: "content/news",
						slug: { from: "title" },
						fields: {},
						translatedFields: {
							title: fields.text({ label: "Title" }),
							author: fields.reference({ label: "Author", collection: "people" }),
						},
					}),
				},
			}),
		).toThrow('references unknown collection "people"');
	});

	test("validates each translation as a whole", () => {
		const { cms } = getCmsFixture();
		const { schema, defaultValue } = cms.config.collections.news;

		expect(defaultValue()).toEqual({
			date: "",
			translations: { en: { title: "", content: "" } },
		});
		expect(
			v.is(schema, { date: "2026-01-01", translations: { en: { title: "A", content: "" } } }),
		).toBe(true);

		const result = v.safeParse(schema, {
			date: "2026-01-01",
			translations: { de: { title: "A" } },
		});

		expect(result.issues?.map((issue) => v.getDotPath(issue))).toEqual(["translations.de.content"]);
	});
});

describe("reader", () => {
	test("without a locale, returns all translations", async () => {
		const { cms } = getCmsFixture();
		const entry = await cms.createReader().entry("news", "both");

		expect(entry?.data.translations.de?.title).toBe("Zebra");
	});

	test("returns plain values in the locale", async () => {
		const { cms } = getCmsFixture();
		const entry = await cms.createReader().withLocale("de").entry("news", "both");

		expect(entry).toEqual({
			collection: "news",
			id: "both",
			isTranslated: true,
			locales: ["en", "de"],
			data: { date: "2026-01-01", image: "photo", title: "Zebra", content: "Inhalt" },
		});

		/** Type checks only once it is known to be translated. */
		if (entry?.isTranslated === true) {
			const data: InferEntry<typeof cms.config.collections.news> = entry.data;

			expect(data.title).toBe("Zebra");
		}
	});

	test("tells entries which are not translated from ones which do not exist", async () => {
		const { cms } = getCmsFixture();
		const reader = cms.createReader().withLocale("de");

		expect(await reader.entry("news", "missing")).toBeUndefined();
		expect(await reader.entry("news", "english")).toEqual({
			collection: "news",
			id: "english",
			isTranslated: false,
			locales: ["en"],
			data: { date: "2026-02-01" },
		});
	});

	test("lists translated entries, sorted by the values in the locale", async () => {
		const { cms } = getCmsFixture();
		const reader = cms.createReader();

		const titles = async (locale: "de" | "en"): Promise<Array<string>> =>
			(await reader.withLocale(locale).list("news")).map((entry) => entry.data.title);

		expect(await titles("en")).toEqual(["Apple", "Banana", "Cherry"]);
		expect(await titles("de")).toEqual(["Äpfel", "Zebra"]);
	});

	test("includes untranslated entries on request", async () => {
		const { cms } = getCmsFixture();
		const reader = cms.createReader().withLocale("de");

		const all = await reader.list("news", { includeUntranslated: true });

		expect(all.map((entry) => [entry.id, entry.isTranslated])).toEqual([
			["umlaut", true],
			["both", true],
			["english", false],
		]);
		expect((await reader.entries("news", ["english", "both"])).map(({ id }) => id)).toEqual([
			"both",
		]);
		expect(
			(await reader.entries("news", ["english", "both"], { includeUntranslated: true })).map(
				({ id }) => id,
			),
		).toEqual(["english", "both"]);
	});

	test("collections without translated fields are the same in all locales", async () => {
		const { cms } = getCmsFixture();
		const [person] = await cms.createReader().withLocale("de").list("people");

		expect(person).toEqual({
			collection: "people",
			id: "jane",
			isTranslated: true,
			locales: ["en", "de"],
			data: { name: "Jane" },
		});
	});

	test("reads singletons", async () => {
		const { cms } = getCmsFixture();
		const reader = cms.createReader();

		expect(await reader.withLocale("en").singleton("home")).toEqual({
			isTranslated: true,
			locales: ["en"],
			data: { title: "Welcome" },
		});
		expect(await reader.withLocale("de").singleton("home")).toEqual({
			isTranslated: false,
			locales: ["en"],
			data: {},
		});
	});

	test("rejects unknown locales", () => {
		const { cms } = getCmsFixture();

		expect(() => cms.createReader().withLocale("fr" as "en")).toThrow('Unknown locale "fr"');
	});

	test("tags reads like without a locale", async () => {
		const { cms } = getCmsFixture();
		const tags: Array<string> = [];
		const reader = cms.createReader({ onRead: (newTags) => tags.push(...newTags) });

		await reader.withLocale("de").entry("news", "english");

		expect(tags).toEqual(["cms", "cms:entry:news:english"]);
	});

	test("fails for invalid translations", async () => {
		const { cms } = getCmsFixture({
			"content/news/broken": { date: "2026-01-01", translations: { de: {} } },
		});

		expect(
			await getRejection(cms.createReader().withLocale("en").entry("news", "broken")),
		).toBeInstanceOf(ContentValidationError);
	});
});

describe("paths", () => {
	test("lists the paths of all translations, and keeps them together", async () => {
		const { cms } = getCmsFixture();
		const reader = cms.createReader();

		expect(await getContentAlternates(cms.config, reader)).toEqual([
			{ en: "/en" },
			{ en: "/en/news/umlaut", de: "/de/news/umlaut" },
			{ en: "/en/news/english" },
			{ en: "/en/news/both", de: "/de/news/both" },
		]);
		expect(await getContentPaths(cms.config, reader)).toHaveLength(6);
	});

	test("previews get the locale, and its values", () => {
		const { cms } = getCmsFixture();
		const { news } = cms.config.collections;
		const entry = { id: "a", data: { translations: { de: { title: "A", content: "" } } } };

		expect(getEntryPath(cms.config, news, entry, "de")).toBe("/de/news/a");
		expect(getEntryPath(cms.config, news, entry, "en")).toBeUndefined();
	});
});

describe("writing", () => {
	test("saves, previews, and publishes a new translation", async () => {
		const { cms } = getCmsFixture();
		const target = { kind: "collection", collection: "news", id: "english" } as const;
		const { published } = await cms.drafts.load(target);
		const data = {
			date: "2026-02-01",
			translations: {
				en: { title: "Banana", content: "" },
				de: { title: "Banane", content: "" },
			},
		};

		const saved = await cms.drafts.save({ target, data, revision: published.revision, author });

		expect(saved.isOk()).toBe(true);

		const preview = cms.createPreviewReader(await cms.drafts.list()).withLocale("de");

		expect((await preview.entry("news", "english"))?.isTranslated).toBe(true);
		expect((await cms.createReader().withLocale("de").entry("news", "english"))?.isTranslated).toBe(
			false,
		);

		const result = await cms.drafts.publish({
			target,
			data,
			revision: saved.unwrap().revision,
			author,
		});

		expect(result.isOk()).toBe(true);
		expect((await cms.createReader().withLocale("de").entry("news", "english"))?.locales).toEqual([
			"en",
			"de",
		]);
	});

	test("reports issues by locale", async () => {
		const { cms } = getCmsFixture();
		const target = { kind: "collection", collection: "news", id: "english" } as const;
		const { published } = await cms.drafts.load(target);

		const result = await cms.drafts.save({
			target,
			data: { date: "2026-02-01", translations: { de: { title: "", content: "" } } },
			revision: published.revision,
			author,
		});

		expect(
			result.isErr() &&
				result.error._tag === "EntryValidationError" &&
				result.error.issues[0]!.path,
		).toBe("translations.de.title");
	});
});

test("the admin ui lists missing translations, and labels entries by any translation", async () => {
	const { cms } = getCmsFixture({
		"content/news/german": {
			date: "2026-01-01",
			translations: { de: { title: "Nur Deutsch", content: "" } },
		},
	});
	const revision = (await cms.storage.resolve("main"))!;
	const summaries = await listEntrySummaries(
		cms,
		"news",
		cms.config.collections.news,
		revision,
		[],
	);

	expect(summaries).toMatchObject([
		{ id: "german", label: "Nur Deutsch", isValid: true, missingTranslations: ["English"] },
	]);
});

test("finds usages of media in translated fields", async () => {
	const { cms } = getCmsFixture({
		"content/news/a": {
			date: "2026-01-01",
			translations: { de: { title: "A", content: "", cover: "photo" } },
		},
	});

	expect(await cms.getMedia().findUsages("photo")).toMatchObject([
		{ path: "translations.de.cover", isDraft: false },
	]);
});

describe("media", () => {
	const config = defineConfig({
		locales,
		collections: { media: createMediaCollection({ translated: true }) },
	});
	const data = { filename: "a.png", translations: { en: { alt: "A photo" } } };

	test("has alternative text in the locale, or none", () => {
		expect(getImageData(config, data, { locale: "en" })?.alt).toBe("A photo");
		expect(getImageData(config, data, { locale: "de" })?.alt).toBe("");
		expect(getImageData(config, data, { alt: "Override" })?.alt).toBe("Override");
	});

	test("needs a locale", () => {
		expect(() => getImageData(config, data, {})).toThrow("need a `locale`");
	});

	test("does not need one unless translated", () => {
		const plain = defineConfig({ collections: { media: createMediaCollection() } });

		expect(getImageData(plain, { alt: "A photo" }, {})?.alt).toBe("A photo");
	});
});

test("search only returns, and counts, results in the locale", async () => {
	const backend = createMemorySearchBackend();

	await backend.replaceAll({
		revision: "1",
		documents: [
			{ id: "en:a", type: "news", locale: "en", title: "Digital archive", text: "", url: "/en/a" },
			{ id: "de:a", type: "news", locale: "de", title: "Digital Archiv", text: "", url: "/de/a" },
		],
	});

	const results = await backend.search({ query: "digital", locale: "de", page: 1, perPage: 10 });

	expect(results.hits.map((hit) => hit.document)).toEqual([
		{ id: "de:a", type: "news", locale: "de", title: "Digital Archiv", url: "/de/a" },
	]);
	expect(results).toMatchObject({ total: 1, counts: { news: 1 } });
	expect((await backend.search({ query: "digital", page: 1, perPage: 10 })).total).toBe(2);
});
