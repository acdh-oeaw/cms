import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { ChangesList } from "../src/admin/components/changes-list.tsx";
import { FormContext } from "../src/admin/components/field-control.tsx";
import { getChanges } from "../src/schema/changes.ts";
import { diffItems, diffText } from "../src/schema/diff.ts";
import { block, collection, defineConfig, fields, optional } from "../src/schema/public.ts";

const text = (label: string) => fields.text({ label });

const { locales, collections } = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			fields: {
				date: fields.date({ label: "Date" }),
				note: optional(text("Note")),
				tags: fields.array(text("Tag"), { label: "Tags" }),
				link: fields.object({ label: "Link", fields: { url: text("Url") } }),
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						hero: block({
							label: "Hero",
							fields: { image: text("Image") },
							translatedFields: { heading: text("Heading") },
						}),
						quote: block({ label: "Quote", fields: { quote: text("Quote") } }),
					},
				}),
			},
			translatedFields: {
				title: text("Title"),
				content: fields.richText({ label: "Content", marks: ["link", "bold"] }),
			},
		}),
	},
});
const { pages } = collections;

const paragraph = (value: string, href?: string) => {
	return {
		type: "paragraph",
		content: [
			{
				type: "text",
				text: value,
				...(href != null ? { marks: [{ type: "link", attrs: { href } }] } : {}),
			},
		],
	};
};
const doc = (...content: Array<object>) => {
	return { type: "doc", content };
};
const hero = (id: string, heading: string) => {
	return {
		id,
		type: "hero",
		data: { image: "a", translations: { en: { heading }, de: { heading: "Titel" } } },
	};
};
const base = {
	date: "2026-01-01",
	tags: ["a", "b"],
	link: { url: "/a" },
	sections: [hero("1", "One"), hero("2", "Two")],
	translations: {
		en: { title: "Page", content: doc(paragraph("One"), paragraph("Two")) },
		de: { title: "Seite", content: doc() },
	},
};

const compare = (changes: object, before: object = base) =>
	getChanges(pages, { before, after: { ...base, ...changes } });

describe("changes", () => {
	test("names fields, and languages", () => {
		const { en, de } = base.translations;

		expect(compare({})).toEqual([]);
		expect(
			compare({
				date: "2026-01-02",
				note: "New",
				tags: [],
				link: { url: "/b" },
				translations: { en, de: { ...de, title: "Neu" } },
			}),
		).toMatchObject([
			{ path: "date", type: "changed", labels: ["Date"], before: "2026-01-01" },
			{ path: "note", type: "added", labels: ["Note"], after: "New" },
			{ path: "tags", type: "removed", labels: ["Tags"] },
			{ path: "link.url", type: "changed", labels: ["Link", "Url"] },
			{ path: "translations.de.title", type: "changed", labels: ["Title"], locale: "de" },
		]);
	});

	test("ignores what looks the same", () => {
		const { en, de } = base.translations;

		expect(compare({ note: "" })).toEqual([]);
		expect(
			compare({
				translations: { en, de: { ...de, content: doc({ type: "paragraph" }) } },
			}),
		).toEqual([]);
	});

	test("ignores the empty paragraph after a trailing block", () => {
		const { en, de } = base.translations;
		const content = doc(...en.content.content, { type: "paragraph" });

		expect(compare({ translations: { de, en: { ...en, content } } })).toEqual([]);
	});

	test("shows a translation which was added, or removed, as a whole", () => {
		const { en, de } = base.translations;

		expect(compare({ translations: { en } })).toMatchObject([
			{ type: "removed", labels: ["Translation"], locale: "de", before: de },
		]);
		expect(compare({}, { ...base, translations: { en } })).toMatchObject([
			{ type: "added", labels: ["Translation"], locale: "de", after: de },
		]);
	});

	test("recognizes sections which were moved, and changed", () => {
		const [one] = base.sections;
		const quote = { id: "3", type: "quote", data: { quote: "Q" } };

		expect(compare({ sections: [hero("2", "New"), one] })).toMatchObject([
			{ path: "sections", type: "moved", labels: ["Sections"] },
			{
				path: "sections.2.translations.en.heading",
				type: "changed",
				labels: ["Sections", "1. Hero", "Heading"],
				locale: "en",
				before: "Two",
				after: "New",
			},
		]);
		/** Adding, and removing, some does not move the others. */
		expect(compare({ sections: [quote, one] })).toMatchObject([
			{ type: "removed", labels: ["Sections", "2. Hero"] },
			{ type: "added", labels: ["Sections", "1. Quote"], after: { quote: "Q" } },
		]);
		/** Another type with the same id. */
		const replaced = compare({ sections: [{ ...quote, id: "1" }, base.sections[1]] });
		expect(replaced.map(({ type }) => type)).toEqual(["removed", "added"]);
		expect(new Set(replaced.map(({ path }) => path)).size).toBe(2);
	});
});

describe("diffs", () => {
	test("find what is the same in lists", () => {
		expect(diffItems(["a", "b", "c", "d"], ["a", "x", "c", "y", "d"])).toEqual([
			{ type: "same", items: ["a"] },
			{ type: "removed", items: ["b"] },
			{ type: "added", items: ["x"] },
			{ type: "same", items: ["c"] },
			{ type: "added", items: ["y"] },
			{ type: "same", items: ["d"] },
		]);
		expect(diffItems([], [])).toEqual([]);
		expect(diffItems(["a", "a"], ["a"])).toEqual([
			{ type: "same", items: ["a"] },
			{ type: "removed", items: ["a"] },
		]);
	});

	test("always lead from one version to the other", () => {
		const letters = ["a", "b", "c"];
		const create = (seed: number) =>
			Array.from({ length: seed % 7 }, (_, index) => letters[(seed * (index + 3) + index) % 3]!);

		for (let seed = 0; seed < 200; seed += 1) {
			const [before, after] = [create(seed), create(seed * 5 + 1)];
			const parts = diffItems(before, after);
			const without = (type: string) =>
				parts.filter((part) => part.type !== type).flatMap((part) => part.items);

			expect(without("added")).toEqual(before);
			expect(without("removed")).toEqual(after);
		}
	});

	test("compare texts by word", () => {
		expect(diffText("The old, red house.", "The new house.")).toEqual([
			{ type: "same", text: "The " },
			{ type: "removed", text: "old, red" },
			{ type: "added", text: "new" },
			{ type: "same", text: " house." },
		]);
	});

	test("do not take long for long lists", () => {
		const create = (prefix: string) => Array.from({ length: 5000 }, (_, i) => `${prefix}${i}`);

		expect(diffItems(create("a"), create("b")).map(({ type }) => type)).toEqual([
			"removed",
			"added",
		]);
	});
});

test("shows changed words, paragraphs, and links", () => {
	const { de } = base.translations;
	const before = {
		...base,
		translations: {
			de,
			en: {
				title: "Old page",
				content: doc(
					paragraph("First"),
					paragraph("Second"),
					paragraph("Link", "https://a.org"),
					paragraph("Entry", "entry:pages/a"),
				),
			},
		},
	};
	const changes = compare(
		{
			translations: {
				de,
				en: {
					title: "New page",
					content: doc(
						paragraph("First"),
						paragraph("Second"),
						paragraph("Link", "https://b.org"),
						paragraph("Entry", "entry:pages/b#top"),
					),
				},
			},
			sections: [...base.sections, hero("3", "Three")],
		},
		before,
	);
	const html = renderToStaticMarkup(
		<FormContext
			value={{
				issues: new Map(),
				showIssues: false,
				referenceOptions: { pages: [{ id: "a", label: "About" }] },
				collectionLabels: {},
				translation: {
					locales,
					locale: "en",
					onSelectLocale() {},
					entryLocales: ["en", "de"],
					compareLocale: undefined,
					onCompare() {},
					onCopyField() {},
					copies: {},
				},
			}}
		>
			<ChangesList changes={changes} />
		</FormContext>,
	);

	expect(html).toMatch(/<del[^>]*>Old<\/del><ins[^>]*>New<\/ins> page/);
	expect(html).toContain("2 unchanged paragraphs or blocks");
	expect(html).toContain("https://a.org");
	expect(html).toContain("https://b.org");
	/** Links to entries have no url in the admin ui. */
	expect(html).toContain("(About)");
	expect(html).toContain("(pages/b#top)");
	expect(html).not.toContain("First");
	/** Links would leave the form. */
	expect(html).not.toContain("<a ");
	expect(html).toContain("Sections › 3. Hero");
	expect(html).toContain("Three");
	expect(html).toMatch(/<dt[^>]*>Deutsch<\/dt>/);
});
