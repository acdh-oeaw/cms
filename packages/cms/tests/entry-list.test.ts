import { expect, test } from "bun:test";

import { getEntryList } from "../src/admin/shared/entry-list.ts";
import type { CollectionProps } from "../src/admin/page-props.ts";
import type { EntrySummary } from "../src/summaries.ts";

function createEntry(id: string, changes: Partial<EntrySummary> = {}): EntrySummary {
	return {
		id,
		label: id,
		isValid: true,
		status: "published",
		missingTranslations: [],
		...changes,
	};
}

function createProps(selected?: string): CollectionProps {
	return {
		name: "news",
		label: "News",
		entries: [
			createEntry("a", { missingTranslations: ["Deutsch"] }),
			createEntry("b", { status: "changed" }),
			createEntry("c", { status: "draft", isValid: false }),
		],
		languages: [
			{ id: "en-GB", label: "English" },
			{ id: "de-AT", label: "Deutsch" },
		].map((language) => ({ ...language, isSelected: language.id === selected })),
	};
}

const getIds = (list: ReturnType<typeof getEntryList>) => list.items.map(({ entry }) => entry.id);

test("shows all entries, and only statuses which there are", () => {
	const list = getEntryList(createProps(), { query: " " });

	expect(getIds(list)).toEqual(["a", "b", "c"]);
	expect(list).toMatchObject({ total: 3, translated: 3, isFiltered: false, language: undefined });
	expect(list.items.map((item) => item.isUntranslated)).toEqual([true, false, false]);
	expect(list.items[0]!.href).toBe("/admin/collections/news/entries/a");
	expect(list.newEntryHref).toBe("/admin/collections/news/new");
	expect(list.statuses).toEqual([
		{ status: "changed", count: 1 },
		{ status: "draft", count: 1 },
		{ status: "invalid", count: 1 },
		{ status: "untranslated", count: 1 },
	]);
});

test("shows what is not translated to the language last, and keeps the language in links", () => {
	const list = getEntryList(createProps("de-AT"), { query: "" });

	expect(getIds(list)).toEqual(["b", "c", "a"]);
	expect(list).toMatchObject({ translated: 2, language: { id: "de-AT", label: "Deutsch" } });
	expect(list.items[0]!.href).toBe("/admin/collections/news/entries/b?locale=de-AT");
	expect(list.newEntryHref).toBe("/admin/collections/news/new?locale=de-AT");
});

test("keeps the filter when changing the language, and shows a selected status without entries", () => {
	const list = getEntryList(createProps("en-GB"), { query: "x", status: "untranslated" });

	expect(getIds(list)).toEqual([]);
	expect(list).toMatchObject({ total: 3, isFiltered: true });
	expect(list.statuses).toContainEqual({ status: "untranslated", count: 0 });
	expect(list.getLanguageHref("de-AT")).toBe(
		"/admin/collections/news?locale=de-AT&q=x&status=untranslated",
	);
	expect(list.getLanguageHref(null)).toBe("/admin/collections/news?q=x&status=untranslated");
});
