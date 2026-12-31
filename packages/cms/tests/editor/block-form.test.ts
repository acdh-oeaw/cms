import { describe, expect, test } from "bun:test";

import { createBlockForm, expectBlock, getBlockField } from "../../src/editor/block-form.ts";
import { block, fields, optional } from "../../src/schema/index.ts";

const section = block({ label: "Section", fields: { title: fields.text({ label: "Title" }) } });
const hotspots = block({
	label: "Hotspots",
	fields: {
		image: fields.image({ label: "Image" }),
		caption: optional(fields.text({ label: "Caption" })),
		items: fields.array(
			fields.object({
				label: "Item",
				fields: { x: fields.number({ label: "X" }), y: fields.number({ label: "Y" }) },
			}),
			{ label: "Items" },
		),
		sections: fields.blocks({ label: "Sections", blocks: { section } }),
	},
});

function setup(initial: Record<string, unknown>) {
	let value: unknown = initial;
	const changes: Array<unknown> = [];
	const form = createBlockForm({
		block: hotspots,
		data: initial,
		getLatestData: () => value,
		onChange(next) {
			value = next;
			changes.push(next);
		},
		issues: new Map(),
		showIssues: false,
		media: [
			{ id: "a", label: "a.png", url: "/media/a/a.png", width: 4, height: 3 },
			{ id: "b", label: "b.png" },
		],
	});

	return { changes, form };
}

test("changes several fields at once", () => {
	const { changes, form } = setup({ image: "a", items: [{ x: 1, y: 2 }] });

	form.update((value) => {
		return { ...value, items: value.items?.map(() => ({ x: 3, y: 4 })) };
	});

	expect(changes).toEqual([{ image: "a", items: [{ x: 3, y: 4 }] }]);
});

test("does not lose changes which follow each other", () => {
	const { changes, form } = setup({ image: "a", caption: "A", items: [{ x: 1, y: 2 }] });

	form.setValue(["items", 0, "x"], 5);
	form.setValue(["caption"], undefined);

	expect(changes.at(-1)).toEqual({ image: "a", items: [{ x: 5, y: 2 }] });
});

test("returns files of the media library", () => {
	const { form } = setup({});

	expect(form.getMedia("a")).toMatchObject({ url: "/media/a/a.png", width: 4, height: 3 });
	expect(form.getMedia("b")).toBeUndefined();
	expect(form.getMedia("")).toBeUndefined();
	expect(form.getMedia(undefined)).toBeUndefined();
});

test("finds fields by path", () => {
	const value = { sections: [{ id: "1", type: "section", data: {} }] };
	const getLabel = (...path: Array<number | string>) => getBlockField(hotspots, value, path)?.label;

	expect(getLabel("image")).toBe("Image");
	expect(getLabel("items")).toBe("Items");
	expect(getLabel("items", 0)).toBe("Item");
	expect(getLabel("items", 0, "x")).toBe("X");
	expect(getLabel("sections", 0, "data", "title")).toBe("Title");
	expect(getLabel("sections", 1, "data", "title")).toBeUndefined();
	expect(getLabel("items", "x")).toBeUndefined();
	expect(getLabel("image", "x")).toBeUndefined();
	expect(getLabel("toString")).toBeUndefined();
	expect(getLabel()).toBeUndefined();
});

describe("sections with translated fields", () => {
	const quote = block({
		label: "Quote",
		fields: { year: fields.number({ label: "Year" }) },
		translatedFields: { text: fields.text({ label: "Text" }) },
	});
	const initial = { year: 1, translations: { de: { text: "A" }, en: { text: "B" } } };

	function setupQuote(data: unknown, locale?: string) {
		let latest = data;
		const form = createBlockForm({
			block: quote,
			data,
			getLatestData: () => latest,
			onChange(next) {
				latest = next;
			},
			path: ["sections", 0, "data"],
			locale,
			issues: new Map([
				["sections.0.data.year", [{ code: "invalid" as const }]],
				["sections.0.data.translations.de.text", [{ code: "required" as const }]],
				["sections.0.data.translations.en.text", [{ code: "required" as const }]],
				["sections.1.data.year", [{ code: "invalid" as const }]],
			]) as never,
			showIssues: true,
			media: [],
		});

		return { form, getLatest: () => latest };
	}

	test("have one value, in the language which is edited", () => {
		const { form, getLatest } = setupQuote(initial, "de");

		expect(form.value).toEqual({ year: 1, text: "A" });

		form.update((value) => {
			return { ...value, year: 2, text: "C" };
		});

		expect(getLatest()).toEqual({
			year: 2,
			translations: { de: { text: "C" }, en: { text: "B" } },
		});
	});

	test("have issues, and fields, by path in the value", () => {
		const { form } = setupQuote(initial, "de");

		expect([...form.issues.keys()]).toEqual(["year", "text", "translations.en.text"]);
		expect(form.getFieldPath(["text"])).toEqual([
			"sections",
			0,
			"data",
			"translations",
			"de",
			"text",
		]);
		expect(form.getFieldPath(["year"])).toEqual(["sections", 0, "data", "year"]);
		expect(getBlockField(quote, form.value, ["text"])?.label).toBe("Text");
	});

	test("are only translated on request", () => {
		const { form, getLatest } = setupQuote({ year: 1, translations: { en: { text: "B" } } }, "de");

		expect(form.isTranslationMissing).toBe(true);
		form.setValue(["text"], "A");
		expect(getLatest()).toEqual({ year: 1, translations: { en: { text: "B" } } });

		form.addTranslation();
		form.setValue(["text"], "A");
		expect(getLatest()).toEqual(initial);
	});
});

test("components are only used for the block they were made for", () => {
	const callout = block({ label: "Callout", fields: { text: fields.text({ label: "Text" }) } });
	const quote = block({ label: "Quote", fields: { source: fields.text({ label: "Source" }) } });
	const form = createBlockForm({
		block: callout,
		data: { text: "A" },
		onChange() {
			/** Not changed here. */
		},
		issues: new Map(),
		showIssues: false,
		media: [],
	});

	/** The one in the config can be a copy. */
	expect(expectBlock(form, { ...callout }).value.text).toBe("A");
	expect(() => expectBlock(form, quote)).toThrow(
		'for the block "Quote", but is used for "Callout"',
	);
});
