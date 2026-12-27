import { describe, expect, test } from "bun:test";

import { createDrafts } from "../src/drafts.ts";
import { mergeChanges } from "../src/schema/merge.ts";
import { block, collection, defineConfig, fields, optional } from "../src/schema/public.ts";
import { createGitHubClient, createStaticTokenProvider } from "../src/storage/github/client.ts";
import { createGitHubStorage } from "../src/storage/github/storage.ts";
import { createFakeGitHub } from "./github/fake-github.ts";

const text = (label: string) => fields.text({ label });

const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			fields: {
				date: text("Date"),
				note: optional(text("Note")),
				tags: fields.array(text("Tag"), { label: "Tags" }),
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						hero: block({
							label: "Hero",
							fields: { image: text("Image") },
							translatedFields: { heading: text("Heading") },
						}),
					},
				}),
			},
			translatedFields: { title: text("Title"), summary: text("Summary") },
		}),
	},
});
const { pages } = config.collections;

const hero = (id: string, en: string, de: string, image = "a") => {
	return {
		id,
		type: "hero",
		data: { image, translations: { en: { heading: en }, de: { heading: de } } },
	};
};
const base = {
	date: "2026",
	tags: ["a"],
	sections: [hero("1", "One", "Eins"), hero("2", "Two", "Zwei")],
	translations: { en: { title: "Page", summary: "" }, de: { title: "Seite", summary: "" } },
};
const en = (title: string, summary = "") => {
	return { ...base.translations, en: { title, summary } };
};
const de = (title: string, summary = "") => {
	return { ...base.translations, de: { title, summary } };
};

describe("merging changes", () => {
	const merge = (mine: object, theirs: object) =>
		mergeChanges(pages, {
			base,
			mine: { ...base, ...mine },
			theirs: { ...base, ...theirs },
		});
	const merged = (data: object) => {
		return { data: { ...base, ...data }, conflicts: [] };
	};

	test("combines different languages, and fields", () => {
		expect(merge({ translations: de("Neu") }, { translations: en("New"), date: "2027" })).toEqual(
			merged({
				date: "2027",
				translations: { en: { title: "New", summary: "" }, de: { title: "Neu", summary: "" } },
			}),
		);
		expect(
			merge({ translations: en("New") }, { translations: en("Page", "Short"), note: "Note" }),
		).toEqual(merged({ translations: en("New", "Short"), note: "Note" }));
	});

	test("names fields which both changed", () => {
		const { conflicts } = merge(
			{ translations: de("Neu"), tags: ["a", "b"] },
			{ translations: de("Neuer"), tags: ["c", "a"] },
		);

		expect(conflicts).toEqual([
			{ label: "Tags", locale: undefined },
			{ label: "Title", locale: "de" },
		]);
		/** Both made the same change. */
		expect(merge({ date: "2027" }, { date: "2027" })).toEqual(merged({ date: "2027" }));
	});

	test("does not merge changes to a language which someone removed", () => {
		const { conflicts } = merge(
			{ translations: de("Neu") },
			{ translations: { en: base.translations.en } },
		);

		expect(conflicts).toHaveLength(1);
		expect(merge({ date: "2027" }, { translations: { en: base.translations.en } })).toEqual(
			merged({ date: "2027", translations: { en: base.translations.en } }),
		);
	});

	test("merges sections, also when one of them moved, added, or removed some", () => {
		const [one, two] = base.sections;

		expect(
			merge(
				{ sections: [hero("1", "One", "Neu"), two] },
				{ sections: [hero("3", "New", "Neu"), two, hero("1", "New", "Eins", "b")] },
			),
		).toEqual(merged({ sections: [hero("3", "New", "Neu"), two, hero("1", "New", "Neu", "b")] }));
		expect(merge({ sections: [hero("1", "One", "Neu"), two] }, { sections: [one] })).toEqual(
			merged({ sections: [hero("1", "One", "Neu")] }),
		);
	});

	test("does not lose changes to sections which someone removed, or guess an order", () => {
		const [one, two] = base.sections;
		const conflicts = [{ label: "Sections", locale: undefined }];

		expect(merge({ sections: [hero("1", "One", "Neu"), two] }, { sections: [two] })).toMatchObject({
			conflicts,
		});
		expect(merge({ sections: [two] }, { sections: [hero("1", "One", "Neu"), two] })).toMatchObject({
			conflicts,
		});
		expect(merge({ sections: [two, one] }, { sections: [one] })).toMatchObject({ conflicts });
		expect(
			merge(
				{ sections: [hero("1", "One", "Neu"), two] },
				{ sections: [hero("1", "One", "Neuer"), two] },
			).conflicts,
		).toEqual([{ label: "Heading", locale: "de" }]);
	});
});

describe("saving drafts", () => {
	const author = { name: "Jane Doe", email: "jane@example.org" };
	const actor = { role: "editor", identity: author } as const;
	const target = { kind: "collection", collection: "pages", id: "a" } as const;

	async function setup() {
		const github = createFakeGitHub({
			files: { "content/pages/a/index.json": JSON.stringify(base) },
		});
		const client = createGitHubClient({
			repository: "owner/repo",
			auth: createStaticTokenProvider("t"),
			fetch: github.fetch,
		});
		const drafts = createDrafts({ config, storage: createGitHubStorage({ client, refTtl: 0 }) });
		const { revision } = (await drafts.load(target)).published;

		return {
			drafts,
			revision,
			save: (change: object, since = revision) =>
				drafts.save({ target, data: { ...base, ...change }, revision: since, actor }),
			publish: (change: object, since = revision) =>
				drafts.publish({ target, data: { ...base, ...change }, revision: since, actor }),
		};
	}

	const both = { en: { title: "New", summary: "" }, de: { title: "Neu", summary: "" } };

	test("merges a draft someone else started, and saved again", async () => {
		const { drafts, save } = await setup();
		const first = (await save({ translations: en("New") })).unwrap();
		const second = (await save({ translations: de("Neu") })).unwrap();

		expect(first.mergedData).toBeUndefined();
		expect(second.mergedData).toEqual({ ...base, translations: both });
		expect((await drafts.load(target)).draft).toMatchObject({
			revision: second.revision,
			data: { translations: both },
		});

		/** The first one still has their own version. */
		const third = (await save({ translations: en("Newer") }, first.revision)).unwrap();

		expect(third.mergedData).toMatchObject({
			translations: { en: { title: "Newer" }, de: { title: "Neu" } },
		});
	});

	test("merges what someone else published", async () => {
		const { drafts, save, publish } = await setup();

		expect((await publish({ translations: en("New") })).isOk()).toBe(true);
		expect((await save({ translations: de("Neu") })).unwrap().mergedData).toMatchObject({
			translations: both,
		});

		const { published, draft } = await drafts.load(target);

		expect(published.data).toMatchObject({ translations: en("New") });
		/** Based on what is published now, so it can be published too. */
		expect((await publish({ translations: both }, draft!.revision)).isOk()).toBe(true);
	});

	test("fails if both changed the same field", async () => {
		const { drafts, save } = await setup();
		const first = (await save({ translations: de("Neu") })).unwrap();
		const second = await save({ translations: de("Neuer") });

		expect(second.isErr() && second.error._tag).toBe("EntryConflictError");
		expect(second.isErr() && second.error).toMatchObject({
			code: "merge-conflict",
			fields: [{ label: "Title", locale: "de" }],
		});
		expect((await drafts.load(target)).draft?.revision).toBe(first.revision);
	});

	test("does not publish changes of someone else which were not seen", async () => {
		const { drafts, save, publish } = await setup();
		await save({ translations: en("New") });
		const result = await publish({ translations: de("Neu") });

		expect(result.isErr() && result.error).toMatchObject({ code: "publish-conflict" });
		expect((await drafts.load(target)).published.data).toEqual(base);
	});
});
