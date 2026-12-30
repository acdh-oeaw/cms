import { expect, test } from "bun:test";

import { createBlockForm, getBlockField } from "../../src/editor/block-form.ts";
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
		value: initial,
		getLatestValue: () => value,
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
