import { expect, test } from "bun:test";

import { createReader } from "../src/reader.ts";
import { block, collection, defineConfig, fields } from "../src/schema/public.ts";
import { addSectionIds, renewSectionIds } from "../src/schema/section-ids.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const title = fields.text({ label: "Title" });
const text = block({ label: "Text", fields: { title } });
const group = block({
	label: "Group",
	fields: { items: fields.blocks({ label: "Items", blocks: { text } }) },
});
const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			fields: {
				sections: fields.blocks({ label: "Sections", blocks: { group, text } }),
				rows: fields.array(
					fields.object({
						label: "Row",
						fields: { sections: fields.blocks({ label: "Sections", blocks: { text } }) },
					}),
					{ label: "Rows" },
				),
			},
			translatedFields: {
				title,
				more: fields.blocks({ label: "More", blocks: { text } }),
				content: fields.richText({ label: "Content", blocks: { group } }),
			},
		}),
	},
});
const { pages } = config.collections;

const item = (id?: string) => {
	return { ...(id != null ? { id } : {}), type: "text", data: { title: "A" } };
};
const translation = (...ids: Array<string | undefined>) => {
	return {
		title: "A",
		more: [item(ids[0])],
		content: { type: "doc", content: [{ type: "group", attrs: { items: [item(ids[1])] } }] },
	};
};
const data = {
	sections: [item(), item("section-2"), { type: "group", data: { items: [item(), item("a")] } }],
	rows: [{ sections: [item("a"), item("")] }],
	translations: { en: translation(), de: translation("a", "a") },
};
const expected = {
	sections: [
		item("section-1"),
		item("section-2"),
		{ id: "section-3", type: "group", data: { items: [item("section-4"), item("a")] } },
	],
	rows: [{ sections: [item("section-6"), item("section-7")] }],
	translations: {
		en: translation("section-1", "section-3"),
		de: translation("a", "section-3"),
	},
};

test("sections without an id get one, at any depth", () => {
	expect(addSectionIds(pages, data)).toEqual(expected);
	/** Nothing to do anymore. */
	expect(addSectionIds(pages, expected)).toEqual(expected);
	expect(addSectionIds(pages, undefined)).toBeUndefined();
});

test("content without ids is read with ids", async () => {
	const storage = createMemoryStorage({ "content/pages/a": data });
	const entry = await createReader({ config, storage }).withLocale("en").entry("pages", "a");

	expect(entry?.data.sections.map(({ id }) => id)).toEqual(["section-1", "section-2", "section-3"]);
	expect(entry?.data).toMatchObject({ more: [{ id: "section-1" }] });
});

test("copies get new ids", () => {
	const row = { sections: [item("a"), item("b")] };
	const copy = renewSectionIds(pages.fields.rows.item, row) as typeof row;
	const ids = copy.sections.map(({ id }) => id);

	expect(copy.sections.map(({ data }) => data)).toEqual(row.sections.map(({ data }) => data));
	expect(new Set([...ids, "a", "b"]).size).toBe(4);
});
