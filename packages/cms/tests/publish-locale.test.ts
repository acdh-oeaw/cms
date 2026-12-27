import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { createDrafts } from "../src/drafts.ts";
import { getLocaleVersion } from "../src/schema/publish-locale.ts";
import { addSectionIds } from "../src/schema/section-ids.ts";
import { block, collection, defineConfig, fields } from "../src/schema/public.ts";
import { createGitHubClient, createStaticTokenProvider } from "../src/storage/github/client.ts";
import { createGitHubStorage } from "../src/storage/github/storage.ts";
import { createFakeGitHub } from "./github/fake-github.ts";

const text = (label: string) => fields.text({ label, validation: [v.minLength(1)] });

const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			fields: {
				date: fields.text({ label: "Date" }),
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						hero: block({
							label: "Hero",
							fields: { image: fields.text({ label: "Image" }) },
							translatedFields: { title: text("Title") },
						}),
						quote: block({
							label: "Quote",
							fields: {},
							translatedFields: { title: text("Title") },
						}),
					},
				}),
			},
			translatedFields: { title: text("Title") },
		}),
	},
});
const { pages } = config.collections;

const section = (
	id: string | undefined,
	type: string,
	en: string | undefined,
	de: string | undefined,
	image?: string,
) => {
	return {
		...(id != null ? { id } : {}),
		type,
		data: {
			...(image != null ? { image } : {}),
			translations: {
				...(en != null ? { en: { title: en } } : {}),
				...(de != null ? { de: { title: de } } : {}),
			},
		},
	};
};
const page = (en: string | undefined, de: string | undefined, sections: Array<unknown> = []) => {
	return {
		date: "2026",
		sections,
		translations: {
			...(en != null ? { en: { title: en } } : {}),
			...(de != null ? { de: { title: de } } : {}),
		},
	};
};

describe("the version to publish in one language", () => {
	const getVersion = (data: unknown, published: unknown) =>
		getLocaleVersion(pages, { data, published, locale: "de" });

	test("keeps other languages as published, and names changes for all languages", () => {
		expect(getVersion(page("Changed", "Neu"), page("Page", "Seite"))).toEqual({
			data: page("Page", "Neu"),
			sharedChanges: [],
			hasNewSections: false,
		});
		expect(
			getVersion({ ...page("Changed", "Neu"), date: "2027" }, page("Page", "Seite")),
		).toMatchObject({ data: { date: "2027" }, sharedChanges: ["Date"] });
	});

	test("leaves out languages which are not published", () => {
		expect(getVersion(page("Page", "Neu"), undefined)).toEqual({
			data: page(undefined, "Neu"),
			sharedChanges: [],
			hasNewSections: false,
		});
	});

	test("keeps the published texts of sections, also when these were moved, and changed", () => {
		const published = page("Page", "Seite", [
			section("a", "hero", "A", "A", "a"),
			section("b", "hero", "B", "B", "b"),
		]);
		const data = page("Page", "Seite", [
			section("b", "hero", "B2", "B3", "c"),
			section("c", "quote", "New", "Neu"),
			section("a", "hero", "A2", "A3", "d"),
		]);

		expect(getVersion(data, published)).toEqual({
			data: page("Page", "Seite", [
				section("b", "hero", "B", "B3", "c"),
				section("c", "quote", "New", "Neu"),
				section("a", "hero", "A", "A3", "d"),
			]),
			sharedChanges: ["Sections"],
			hasNewSections: true,
		});
	});

	test("recognizes sections which are published without ids", () => {
		const published = page("Page", "Seite", [
			section(undefined, "quote", "A", "A"),
			section(undefined, "quote", "B", "B"),
		]);
		const { sections } = addSectionIds(pages, published) as ReturnType<typeof page>;

		expect(getVersion(published, published)).toMatchObject({
			sharedChanges: [],
			hasNewSections: false,
		});
		expect(
			getVersion(
				page("Page", "Seite", [sections[1], section("new", "quote", "New", "Neu"), sections[0]]),
				published,
			).data,
		).toEqual(
			page("Page", "Seite", [
				section("section-2", "quote", "B", "B"),
				section("new", "quote", "New", "Neu"),
				section("section-1", "quote", "A", "A"),
			]),
		);
	});

	test("needs new sections to be translated to all published languages", () => {
		const { data } = getVersion(
			page("Page", "Seite", [section("a", "quote", undefined, "Neu")]),
			page("Page", "Seite"),
		);

		expect(v.safeParse(pages.schema, data).issues?.map((issue) => v.getDotPath(issue))).toEqual([
			"sections.0.data.translations.en",
		]);
	});
});

describe("publishing one language", () => {
	const author = { name: "Jane Doe", email: "jane@example.org" };
	const actor = { role: "editor", identity: author } as const;
	const target = { kind: "collection", collection: "pages", id: "a" } as const;
	const draftRef = "cms/drafts/collections/pages/a";

	function setup(files: Record<string, string>) {
		const github = createFakeGitHub({ files });
		const client = createGitHubClient({
			repository: "owner/repo",
			auth: createStaticTokenProvider("t"),
			fetch: github.fetch,
		});
		const drafts = createDrafts({ config, storage: createGitHubStorage({ client, refTtl: 0 }) });
		const file = (ref: string) => {
			const content = github.file(ref, "content/pages/a/index.json");

			return content != null ? (JSON.parse(content) as unknown) : undefined;
		};

		return { drafts, file };
	}

	const files = { "content/pages/a/index.json": JSON.stringify(page("Page", "Seite")) };

	test("keeps the draft of the others, which can be published later", async () => {
		const { drafts, file } = setup(files);
		const { published } = await drafts.load(target);
		const saved = await drafts.save({
			target,
			data: page("", "Neu"),
			revision: published.revision,
			actor,
		});
		const requested = await drafts.requestReview({
			target,
			revision: saved.unwrap().revision,
			actor,
		});

		expect(requested.isErr()).toBe(true);

		/** With a change which was not saved. */
		const result = (
			await drafts.publish({
				target,
				data: page("", "Neuer"),
				revision: saved.unwrap().revision,
				actor,
				locale: "de",
			})
		).unwrap();

		expect(file("main")).toEqual(page("Page", "Neuer"));
		expect(file(draftRef)).toEqual(page("", "Neuer"));
		expect(result.paths).toEqual(["content/pages/a/index.json"]);
		expect((await drafts.load(target)).draft?.revision).toBe(result.draft!.revision);

		const later = await drafts.save({
			target,
			data: page("Page 2", "Neuer"),
			revision: result.draft!.revision,
			actor,
		});
		const all = await drafts.publish({
			target,
			data: page("Page 2", "Neuer"),
			revision: later.unwrap().revision,
			actor,
		});

		expect(all.unwrap().draft).toBeUndefined();
		expect(file("main")).toEqual(page("Page 2", "Neuer"));
		expect(await drafts.list()).toEqual([]);
	});

	test("works without a draft, and leaves none if there are no other changes", async () => {
		const { drafts, file } = setup(files);
		const { published } = await drafts.load(target);
		const result = await drafts.publish({
			target,
			data: page("Page", "Neu"),
			revision: published.revision,
			actor,
			locale: "de",
		});

		expect(result.unwrap().draft).toBeUndefined();
		expect(file("main")).toEqual(page("Page", "Neu"));
		expect(await drafts.list()).toEqual([]);

		const other = await drafts.publish({
			target,
			data: page("Changed", "Neuer"),
			revision: result.unwrap().revision,
			actor,
			locale: "de",
		});

		expect(other.unwrap().draft).toBeDefined();
		expect(file("main")).toEqual(page("Page", "Neuer"));
		expect(file(draftRef)).toEqual(page("Changed", "Neuer"));
	});

	test("publishes new entries", async () => {
		const { drafts, file } = setup({ "readme.md": "" });
		const { published } = await drafts.load(target);
		const result = await drafts.publish({
			target,
			data: page("", "Neu"),
			revision: published.revision,
			actor,
			locale: "de",
		});

		expect(result.isOk()).toBe(true);
		expect(file("main")).toEqual(page(undefined, "Neu"));
		expect(file(draftRef)).toEqual(page("", "Neu"));
	});

	test("still notices when someone else published in the meantime", async () => {
		const { drafts, file } = setup(files);
		const publish = async (locale: string | undefined, data: unknown, revision: string) =>
			drafts.publish({ target, data, revision, actor, locale });

		const { published } = await drafts.load(target);
		const first = await publish("de", page("Changed", "Neu"), published.revision);
		const second = await publish("de", page("Changed", "Mine"), published.revision);

		expect(second.isErr() && second.error._tag).toBe("EntryConflictError");
		expect(first.isOk()).toBe(true);
		expect(file("main")).toEqual(page("Page", "Neu"));
	});

	test("fails, without saving, if the language is incomplete, or missing", async () => {
		const { drafts, file } = setup(files);
		const { revision } = (await drafts.load(target)).published;
		const incomplete = await drafts.publish({
			target,
			data: page("Page", ""),
			revision,
			actor,
			locale: "de",
		});
		const missing = await drafts.publish({
			target,
			data: page("Page", undefined),
			revision,
			actor,
			locale: "de",
		});

		expect(incomplete.isErr() && incomplete.error._tag).toBe("EntryValidationError");
		expect(missing.isErr() && missing.error._tag).toBe("EntryValidationError");
		expect(file("main")).toEqual(page("Page", "Seite"));
		expect(await drafts.list()).toEqual([]);
	});
});
