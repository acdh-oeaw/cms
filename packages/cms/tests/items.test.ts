import { expect, test } from "bun:test";

import {
	type KeyedItems,
	addItem,
	createKeys,
	createSection,
	duplicateItem,
	getInitiallyCollapsed,
	getMovedIndex,
	getSectionSummary,
	getSummary,
	hasCollapsibleItems,
	hasLongFields,
	isAllCollapsed,
	isMove,
	moveKeyedItem,
	removeItem,
	syncKeys,
	toggleAllCollapsed,
	toggleCollapsed,
} from "../src/editor/public.ts";
import { block, fields } from "../src/schema/public.ts";

const paragraph = (text: string) => {
	return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
};

test("summarises an item with its first text, or else the title of what it references", () => {
	const item = {
		image: fields.image({ label: "Image" }),
		url: fields.url({ label: "Url" }),
		title: fields.text({ label: "Title" }),
		caption: fields.richText({ label: "Caption" }),
	};
	const options = { media: [{ id: "a", label: "A photo" }] };

	expect(
		getSummary(item, { image: "a", url: "/", title: "B", caption: paragraph("C") }, options),
	).toBe("B");
	expect(getSummary(item, { image: "a", title: "", caption: paragraph("C") }, options)).toBe("C");
	expect(getSummary(item, { image: "a", title: "" }, options)).toBe("A photo");
	expect(getSummary(item, { image: "missing" }, options)).toBeUndefined();
});

test("only items with lists, or long texts, can be collapsed", () => {
	const title = fields.text({ label: "Title" });
	const reference = fields.reference({ label: "Person", collection: "people" });

	expect(hasLongFields({ title, caption: fields.richText({ label: "Caption" }) })).toBe(false);
	expect(hasLongFields({ people: fields.array(reference, { label: "People" }) })).toBe(false);
	expect(hasLongFields({ text: fields.richText({ label: "Text", nodes: ["heading"] }) })).toBe(
		true,
	);
	expect(
		hasLongFields({
			links: fields.array(fields.object({ label: "Link", fields: { title } }), { label: "Links" }),
		}),
	).toBe(true);
});

test("only items which are groups with long fields can be collapsed", () => {
	const title = fields.text({ label: "Title" });
	const text = fields.richText({ label: "Text", nodes: ["heading"] });
	const list = (item: Parameters<typeof fields.array>[0]) => fields.array(item, { label: "List" });

	expect(hasCollapsibleItems(list(fields.object({ label: "Item", fields: { text } })))).toBe(true);
	expect(hasCollapsibleItems(list(fields.object({ label: "Item", fields: { title } })))).toBe(
		false,
	);
	expect(hasCollapsibleItems(list(text))).toBe(false);
});

function createList(...items: Array<string>): KeyedItems<string> {
	return { items, keys: createKeys(items) };
}

test("keys stay with their items", () => {
	const list = createList("a", "b", "c");
	const [a, b, c] = list.keys;

	expect(new Set(list.keys).size).toBe(3);
	expect(moveKeyedItem(list, 0, 3)).toEqual({ items: ["b", "c", "a"], keys: [b!, c!, a!] });
	expect(moveKeyedItem(list, 2, 0)).toEqual({ items: ["c", "a", "b"], keys: [c!, a!, b!] });
	expect(removeItem(list, 1)).toEqual({ items: ["a", "c"], keys: [a!, c!] });

	const added = addItem(list, "d");
	expect(added.items).toEqual(["a", "b", "c", "d"]);
	expect(added.keys.slice(0, 3)).toEqual([...list.keys]);
	expect(list.keys).not.toContain(added.keys[3]!);

	const duplicated = duplicateItem(list, 0, (item) => `${item} copy`);
	expect(duplicated.items).toEqual(["a", "a copy", "b", "c"]);
	expect(duplicated.keys.toSpliced(1, 1)).toEqual([...list.keys]);
	expect(list.keys).not.toContain(duplicated.keys[1]!);

	expect(list.items).toEqual(["a", "b", "c"]);
});

test("creates new keys only if the items were replaced", () => {
	const { keys } = createList("a", "b");

	expect(syncKeys(keys, ["a", "changed"])).toBe(keys);

	const replaced = syncKeys(keys, ["a", "b", "c"]);
	expect(replaced).toHaveLength(3);
	expect(replaced.some((key) => keys.includes(key))).toBe(false);
});

test.each([
	[1, 0, true, 0],
	[1, 1, false, 1],
	[1, 2, false, 1],
	[1, 3, true, 2],
])("moving item %p before %p", (from, before, expected, index) => {
	expect(isMove(from, before)).toBe(expected);
	expect(getMovedIndex(from, before)).toBe(index);
});

test("collapses lists with more than one item, and new items are expanded", () => {
	expect(getInitiallyCollapsed(["1"]).size).toBe(0);

	const collapsed = getInitiallyCollapsed(["1", "2"]);

	expect(isAllCollapsed(collapsed, ["1", "2"])).toBe(true);
	expect(isAllCollapsed(collapsed, ["1", "2", "3"])).toBe(false);
	expect([...toggleCollapsed(collapsed, "1")]).toEqual(["2"]);
	expect([...toggleAllCollapsed(collapsed, ["1", "2"])]).toEqual([]);
	expect([...toggleAllCollapsed(new Set(["1"]), ["1", "2"])]).toEqual(["1", "2"]);
});

test("creates sections in the languages of the entry, and summarises them in the edited one", () => {
	const text = block({
		label: "Text",
		fields: {},
		translatedFields: { title: fields.text({ label: "Title" }) },
	});
	const section = createSection("text", text, ["en", "de"]);
	const { translations } = section.data as { translations: Record<string, unknown> };

	expect(section).toMatchObject({ id: expect.any(String), type: "text" });
	expect(Object.keys(translations)).toEqual(["en", "de"]);

	const plain = block({ label: "Link", fields: { url: fields.url({ label: "Url" }) } });
	expect(createSection("link", plain, ["en"]).data).not.toHaveProperty("translations");

	const data = { translations: { en: { title: "Hello" }, de: { title: "Hallo" } } };
	expect(getSectionSummary(text, data, {}, "de")).toBe("Hallo");
	expect(getSectionSummary(text, data, {}, "fr")).toBe("Hello");
	expect(getSectionSummary(text, undefined, {}, "de")).toBeUndefined();
});
