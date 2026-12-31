import { expect, test } from "bun:test";
import * as v from "valibot";

import { validate } from "../../src/editor/form.ts";
import { type IssueField, getIssueFields } from "../../src/editor/issue-fields.ts";
import { block, collection, defineConfig, fields } from "../../src/schema/index.ts";

const text = (label: string) => fields.text({ label, validation: [v.minLength(1)] });

const { pages } = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			fields: {
				tags: fields.array(text("Tag"), { label: "Tags", validation: [v.minLength(1)] }),
				source: fields.object({ label: "Source", fields: { name: text("Name") } }),
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						hero: block({
							label: "Hero",
							fields: { link: text("Link") },
							translatedFields: { heading: text("Heading") },
						}),
					},
				}),
			},
			translatedFields: {
				title: text("Title"),
				content: fields.richText({
					label: "Content",
					blocks: { callout: block({ label: "Callout", fields: { note: text("Note") } }) },
				}),
			},
		}),
	},
}).collections;

function getFields(changes: object): Array<IssueField> {
	const data = {
		tags: ["a"],
		source: { name: "a" },
		sections: [],
		translations: { en: { title: "a", content: { type: "doc", content: [] } } },
		...changes,
	};

	return getIssueFields(
		pages,
		data,
		validate(pages.schema, data).map(({ path }) => path),
	);
}

test("names the fields with issues, translated ones first", () => {
	expect(getFields({})).toEqual([]);
	expect(
		getFields({
			tags: [],
			source: { name: "" },
			translations: { en: { title: "", content: { type: "doc", content: [] } } },
		}),
	).toEqual([
		{ path: "translations.en.title", labels: ["Title"], locale: "en" },
		{ path: "tags", labels: ["Tags"] },
		{ path: "source.name", labels: ["Source", "Name"] },
	]);
	expect(getFields({ tags: ["a", ""] })).toEqual([{ path: "tags.1", labels: ["Tags", "Tag 2"] }]);
});

test("names the fields of sections, and sections without a translation", () => {
	const hero = { id: "a", type: "hero" };

	expect(
		getFields({
			sections: [{ ...hero, data: { link: "", translations: { en: { heading: "" } } } }],
		}),
	).toEqual(
		expect.arrayContaining([
			{ path: "sections.0.data.link", labels: ["Sections", "Hero 1", "Link"] },
			{
				path: "sections.0.data.translations.en.heading",
				labels: ["Sections", "Hero 1", "Heading"],
				locale: "en",
			},
		]),
	);
	expect(getFields({ sections: [{ ...hero, data: { link: "a", translations: {} } }] })).toEqual([
		{ path: "sections.0", labels: ["Sections", "Hero 1"], locale: "en" },
	]);
});

test("names custom blocks in rich text, and leads to the rich text", () => {
	const content = { type: "doc", content: [{ type: "callout", attrs: { note: "" } }] };

	expect(getFields({ translations: { en: { title: "a", content } } })).toEqual([
		{
			path: "translations.en.content",
			labels: ["Content", "Callout", "Note"],
			locale: "en",
		},
	]);
});
