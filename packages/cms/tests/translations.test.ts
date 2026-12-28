import { describe, expect, expectTypeOf, test } from "bun:test";

import * as v from "valibot";

import type { Session } from "../src/auth/sessions.ts";
import { getCmsFixture } from "./translations-fixture.ts";
import { getIn } from "../src/editor/form.ts";
import { loadCollection } from "../src/admin/pages.ts";
import { listEntrySummaries } from "../src/summaries.ts";
import { getImageData } from "../src/media/entry.ts";
import { getContentAlternates, getContentPaths } from "../src/paths.ts";
import { ContentValidationError, createReader } from "../src/reader.ts";
import {
	type InferEntry,
	block,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	optional,
} from "../src/schema/public.ts";
import { getPreviewData } from "../src/schema/incomplete.ts";
import { addSectionIds } from "../src/schema/section-ids.ts";
import {
	addTranslation,
	getEntryPath,
	getPathLocale,
	localize,
	removeTranslation,
} from "../src/schema/translations.ts";
import { extractText } from "../src/shared/text.ts";
import { createMemorySearchBackend } from "../src/search/memory.ts";
import { validate } from "../src/writer.ts";
import { getRejection } from "./helpers.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const author = { name: "Jane", email: "jane@example.org" };
const actor = { role: "editor", identity: author } as const;
const session: Session = {
	role: "editor",
	identity: { provider: "test", id: "1", login: "jane", ...author },
};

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

		const saved = await cms.drafts.save({ target, data, revision: published.revision, actor });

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
			actor,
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

		const result = await cms.drafts.publish({
			target,
			data: { date: "2026-02-01", translations: { de: { title: "", content: "" } } },
			revision: published.revision,
			actor,
		});

		expect(
			result.isErr() &&
				result.error._tag === "EntryValidationError" &&
				result.error.issues[0]!.path,
		).toBe("translations.de.title");
	});

	test("saves translations which were only started, but does not publish them, or ask for a review", async () => {
		const { cms } = getCmsFixture();
		const target = { kind: "collection", collection: "news", id: "english" } as const;
		const { published } = await cms.drafts.load(target);
		const data = {
			date: "2026-02-01",
			translations: {
				en: { title: "Banana 2", content: "" },
				de: { title: "", content: "Angefangen" },
			},
		};
		const saved = await cms.drafts.save({ target, data, revision: published.revision, actor });
		const { revision } = saved.unwrap();

		expect((await cms.drafts.load(target)).draft?.data).toEqual(data);

		const requested = await cms.drafts.requestReview({ target, revision, actor });
		const result = await cms.drafts.publish({ target, data, revision, actor });

		expect(requested.isErr() && requested.error._tag).toBe("EntryValidationError");
		expect(result.isErr() && result.error._tag).toBe("EntryValidationError");
		expect((await cms.drafts.load(target)).draft?.revision).toBe(revision);

		const preview = cms.createPreviewReader(await cms.drafts.list());

		expect(await preview.withLocale("en").entry("news", "english")).toMatchObject({
			isTranslated: true,
			locales: ["en"],
			data: { title: "Banana 2" },
		});
		/** Also does not break lists. */
		expect((await preview.withLocale("de").list("news")).map(({ id }) => id)).not.toContain(
			"english",
		);
	});

	test("previews show the published version while fields for all languages are incomplete", async () => {
		const { cms } = getCmsFixture();
		const target = { kind: "collection", collection: "news", id: "english" } as const;
		const { published } = await cms.drafts.load(target);

		const save = (id: string) =>
			cms.drafts.save({
				target: { ...target, id },
				data: { date: "", translations: { en: { title: "Changed", content: "" } } },
				revision: published.revision,
				actor,
			});

		expect((await save("english")).isOk()).toBe(true);
		expect((await save("new")).isOk()).toBe(true);

		const preview = cms.createPreviewReader(await cms.drafts.list()).withLocale("en");

		expect(await preview.entry("news", "english")).toMatchObject({ data: { title: "Banana" } });
		expect(await preview.entry("news", "new")).toBeUndefined();
		expect((await preview.list("news")).map(({ id }) => id)).not.toContain("new");
	});

	test("does not save drafts with values of a wrong type", async () => {
		const { cms } = getCmsFixture();
		const target = { kind: "collection", collection: "news", id: "english" } as const;
		const { published } = await cms.drafts.load(target);
		const result = await cms.drafts.save({
			target,
			data: { date: "2026-02-01", translations: { en: { title: 1, content: "" } } },
			revision: published.revision,
			actor,
		});

		expect(result.isErr() && result.error._tag).toBe("EntryValidationError");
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

test("drafts can have unfinished values, but no unsafe links", () => {
	const { schema } = defineConfig({
		collections: {
			pages: collection({
				label: "Pages",
				path: "content/pages",
				slug: { from: "title" },
				fields: {
					title: fields.text({ label: "Title", validation: [v.minLength(5)] }),
					website: fields.url({ label: "Website" }),
					image: fields.image({ label: "Image" }),
					year: fields.number({ label: "Year" }),
					content: fields.richText({ label: "Content", marks: ["link"] }),
				},
			}),
			media: createMediaCollection(),
		},
	}).collections.pages;
	const link = (href: string) => {
		const marks = [{ type: "link", attrs: { href } }];

		return {
			type: "doc",
			content: [{ type: "paragraph", content: [{ type: "text", text: "A", marks }] }],
		};
	};
	const data = { title: "A", website: "exam", image: "", year: null, content: link("/a") };
	const isDraft = true;

	expect(validate(schema, data).isErr()).toBe(true);
	expect(validate(schema, data, { isDraft }).unwrap()).toEqual(data);
	expect(
		// oxlint-disable-next-line no-script-url
		validate(schema, { ...data, content: link("javascript:alert(1)") }, { isDraft }).isErr(),
	).toBe(true);
	expect(validate(schema, { ...data, title: ["A"] }, { isDraft }).isErr()).toBe(true);
});

describe("sections", () => {
	const text = (label: string) => fields.text({ label, validation: [v.minLength(1)] });
	const hero = block({
		label: "Hero",
		fields: { image: fields.image({ label: "Image" }) },
		translatedFields: { title: text("Title") },
	});
	const divider = block({ label: "Divider", fields: { wide: fields.boolean({ label: "Wide" }) } });
	const common = { label: "Pages", path: "content/pages", slug: { from: "title" } } as const;
	const sections = optional(
		fields.blocks({
			label: "Sections",
			blocks: { hero, divider },
			validation: [v.maxLength(2, "Too many sections.") as never],
		}),
	);

	const config = defineConfig({
		locales,
		collections: {
			media: createMediaCollection(),
			pages: collection({
				...common,
				fields: {
					sections,
					rows: fields.array(fields.object({ label: "Row", fields: { sections } }), {
						label: "Rows",
					}),
				},
				translatedFields: { title: text("Title") },
			}),
		},
	});
	const { pages } = config.collections;

	const section = { type: "hero", data: { image: "photo", translations: { en: { title: "Hi" } } } };
	const data = {
		sections: [section, { type: "divider", data: { wide: true } }],
		rows: [{ sections: [section] }],
		translations: { en: { title: "Page" } },
	};
	const issues = (value: unknown) =>
		v.safeParse(pages.schema, value).issues?.map((issue) => v.getDotPath(issue)) ?? [];

	test("are read in the locale, at any depth", async () => {
		const storage = createMemoryStorage({ "content/pages/a": data });
		const reader = createReader({ config, storage });
		const entry = await reader.withLocale("en").entry("pages", "a");

		expect(entry?.data).toEqual({
			sections: [
				{ id: "section-1", type: "hero", data: { image: "photo", title: "Hi" } },
				{ id: "section-2", type: "divider", data: { wide: true } },
			],
			rows: [
				{ sections: [{ id: "section-3", type: "hero", data: { image: "photo", title: "Hi" } }] },
			],
			title: "Page",
		} as never);

		if (entry?.isTranslated === true) {
			const [first] = entry.data.sections ?? [];
			const title: string | undefined = first?.type === "hero" ? first.data.title : undefined;

			expect(title).toBe("Hi");
		}

		const untranslated = await reader.withLocale("de").entry("pages", "a");

		const { translations: _, ...shared } = addSectionIds(pages, data) as typeof data;

		expect(untranslated?.data).toEqual(shared as never);

		const stored = (await reader.entry("pages", "a"))?.data.sections?.[0];

		expect(stored?.type === "hero" && stored.data.translations.en?.title).toBe("Hi");
	});

	test("need the translations of their entry, and keep the field's own validation", () => {
		expect(issues(data)).toEqual([]);
		expect(
			issues({ ...data, translations: { ...data.translations, de: { title: "Seite" } } }),
		).toEqual(["sections.0.data.translations.de", "rows.0.sections.0.data.translations.de"]);
		expect(
			issues({
				...data,
				sections: [{ type: "hero", data: { image: "photo", translations: { en: { title: "" } } } }],
			}),
		).toEqual(["sections.0.data.translations.en.title"]);
		expect(issues({ ...data, sections: [section, section, section] })).toEqual(["sections"]);
	});

	test("previews leave out languages which a new section is not translated to", async () => {
		const added = {
			type: "hero",
			data: { image: "photo", translations: { en: { title: "New" } } },
		};
		const translated = {
			type: "hero",
			data: { image: "photo", translations: { en: { title: "Hi" }, de: { title: "Hallo" } } },
		};
		const draft = {
			sections: [translated, added],
			rows: [],
			translations: { en: { title: "Page" }, de: { title: "Seite" } },
		};

		expect(getPreviewData(pages, { ...draft, sections: [translated] })).toMatchObject({
			translations: { de: { title: "Seite" } },
		});
		expect(getPreviewData(pages, draft)).toEqual({
			sections: [{ ...section, data: { ...section.data } }, added],
			rows: [],
			translations: { en: { title: "Page" } },
		});
	});

	test("are translated together with their entry", () => {
		const copied = addTranslation(pages, data, "de", "en");

		expect(issues(copied)).toEqual([]);
		expect(localize(pages, copied, "de")).toEqual(localize(pages, data, "en"));
		expect(removeTranslation(pages, copied, "de")).toEqual(data);
		expect(issues(addTranslation(pages, data, "de"))).toContain(
			"sections.0.data.translations.de.title",
		);
	});

	test("are searched in the locale", () => {
		expect(
			extractText({ ...pages.fields, ...pages.translatedFields }, localize(pages, data, "en")),
		).toBe("Hi\nHi\nPage");
	});

	test("rejects blocks which cannot be translated", () => {
		const blocks = fields.blocks({ label: "Sections", blocks: { hero } });
		const media = createMediaCollection();

		expect(() =>
			defineConfig({
				locales,
				collections: {
					media,
					pages: collection({ ...common, fields: { title: text("Title"), blocks } }),
				},
			}),
		).toThrow("needs `translatedFields` too");
		expect(() =>
			defineConfig({
				locales,
				collections: {
					media,
					pages: collection({
						...common,
						fields: {},
						translatedFields: { title: text("Title"), blocks },
					}),
				},
			}),
		).toThrow("of their own");
		expect(() =>
			defineConfig({
				locales,
				collections: {
					media,
					pages: collection({
						...common,
						fields: {
							blocks: fields.blocks({
								label: "Sections",
								blocks: {
									clash: block({
										label: "A",
										fields: { title: text("A") },
										translatedFields: { title: text("A") },
									}),
								},
							}),
						},
						translatedFields: { title: text("Title") },
					}),
				},
			}),
		).toThrow("clashes");
	});
});

test("finds the locale of a path", () => {
	expect(getPathLocale("translations.de-AT.title")).toBe("de-AT");
	expect(getPathLocale("sections.0.data.translations.de.title")).toBe("de");
	expect(getPathLocale("sections.0.data.image")).toBeUndefined();
});

describe("the list of entries", () => {
	test("has labels in the selected language, or else in another", async () => {
		const { cms } = getCmsFixture();
		const result = await loadCollection(cms, session, { collection: "news", locale: "de" });

		expect(result.type === "ok" && result.props.entries).toMatchObject([
			{ label: "Äpfel", missingTranslations: [] },
			{ label: "Banana", missingTranslations: ["Deutsch"] },
			{ label: "Zebra", missingTranslations: [] },
		]);
		expect(result.type === "ok" && result.props.languages).toEqual([
			{ id: "en", label: "English", isSelected: false },
			{ id: "de", label: "Deutsch", isSelected: true },
		]);
	});

	test("ignores unknown languages, and has none for collections which are not translated", async () => {
		const { cms } = getCmsFixture();
		const news = await loadCollection(cms, session, { collection: "news", locale: "constructor" });
		const people = await loadCollection(cms, session, { collection: "people", locale: "de" });

		expect(news.type === "ok" && news.props.languages.some((language) => language.isSelected)).toBe(
			false,
		);
		expect(people.type === "ok" && people.props.languages).toEqual([]);
	});
});

test("reads nested values", () => {
	const data = { sections: [{ data: { title: "A" } }] };

	expect(getIn(data, ["sections", 0, "data", "title"])).toBe("A");
	expect(getIn(data, ["sections", 1, "data", "title"])).toBeUndefined();
	expect(getIn(data, [])).toBe(data);
});

test("infers required and optional fields in one locale", () => {
	const news = collection({
		label: "News",
		path: "content/news",
		slug: { from: "title" },
		fields: {
			tags: fields.array(fields.text({ label: "Tag" }), { label: "Tags" }),
			place: fields.object({ label: "Place", fields: { name: fields.text({ label: "Name" }) } }),
			links: optional(fields.array(fields.url({ label: "Link" }), { label: "Links" })),
		},
		translatedFields: { title: fields.text({ label: "Title" }) },
	});

	type News = InferEntry<typeof news>;

	expectTypeOf<News["tags"]>().toEqualTypeOf<Array<string>>();
	expectTypeOf<News["place"]>().toEqualTypeOf<{ name: string }>();
	expectTypeOf<News["links"]>().toEqualTypeOf<Array<string> | undefined>();
	expectTypeOf<News["title"]>().toEqualTypeOf<string>();
});

test("infers the names of locales", async () => {
	const { cms } = getCmsFixture();
	const reader = cms.createReader();
	const entry = await reader.withLocale("en").entry("news", "both");
	const home = await reader.withLocale("en").singleton("home");
	const alternates = await getContentAlternates(cms.config, reader);

	expectTypeOf(entry!.locales).toEqualTypeOf<Array<"de" | "en">>();
	expectTypeOf(home!.locales).toEqualTypeOf<Array<"de" | "en">>();
	expectTypeOf(alternates[0]!).toEqualTypeOf<Partial<Record<"de" | "en", string>>>();
});
