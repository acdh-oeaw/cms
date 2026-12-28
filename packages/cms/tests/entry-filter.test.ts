import { expect, test } from "bun:test";

import {
	addEntryFilter,
	filterEntries,
	parseEntryFilter,
} from "../src/admin/shared/entry-filter.ts";
import type { EntrySummary } from "../src/summaries.ts";

function createEntry(id: string, label: string, changes: Partial<EntrySummary> = {}): EntrySummary {
	return { id, label, isValid: true, status: "published", missingTranslations: [], ...changes };
}

const entries = [
	createEntry("osterreich", "Österreich im Überblick"),
	createEntry("summer-school", "Summer School 2026", { status: "changed" }),
	createEntry("untitled", "untitled", { status: "draft", isValid: false }),
	createEntry("workshop", "Workshop", { missingTranslations: ["Deutsch"] }),
];

test.each([
	["", ["osterreich", "summer-school", "untitled", "workshop"]],
	["  uberblick OSTER ", ["osterreich"]],
	["2026 summer", ["summer-school"]],
	["summer-sch", ["summer-school"]],
	["summer workshop", []],
])("finds entries by title, or id: %p", (query, ids) => {
	expect(filterEntries(entries, { query }).map((entry) => entry.id)).toEqual(ids);
});

test("filters by status, together with the search", () => {
	const filter = (status: string, query = "", language?: string) =>
		filterEntries(entries, { ...parseEntryFilter(`?status=${status}`), query }, language).map(
			(entry) => entry.id,
		);

	expect(filter("changed")).toEqual(["summer-school"]);
	expect(filter("changed", "workshop")).toEqual([]);
	expect(filter("draft")).toEqual(["untitled"]);
	expect(filter("invalid")).toEqual(["untitled"]);
	expect(filter("untranslated")).toEqual(["workshop"]);
	expect(filter("untranslated", "", "English")).toEqual([]);
	expect(filter("unknown")).toHaveLength(4);
});

test("keeps the filter in the url, next to other parameters", () => {
	const search = addEntryFilter("?locale=de", { query: " a&b ", status: "draft" });

	expect(search).toBe("?locale=de&q=a%26b&status=draft");
	expect(parseEntryFilter(search)).toEqual({ query: "a&b", status: "draft" });
	expect(addEntryFilter(search, { query: "" })).toBe("?locale=de");
	expect(addEntryFilter("?q=a", { query: " " })).toBe("");
});
