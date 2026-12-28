import type { EntrySummary } from "../../summaries.ts";

/** What the list of entries can be limited to. `invalid` entries do not match the schema, e.g. incomplete drafts. */
export const entryFilterStatuses = ["changed", "draft", "invalid", "untranslated"] as const;

export type EntryFilterStatus = (typeof entryFilterStatuses)[number];

export interface EntryFilter {
	query: string;
	/** All entries without it. */
	status?: EntryFilterStatus;
}

/** Without accents, so that e.g. "osterreich" finds "Österreich". */
function normalize(value: string): string {
	return value.normalize("NFKD").replaceAll(/\p{M}/gu, "").toLowerCase();
}

/** The label of the `language` the list is shown in, if any: entries count as translated if they are in that language. */
export function isUntranslated(entry: EntrySummary, language?: string): boolean {
	return language != null
		? entry.missingTranslations.includes(language)
		: entry.missingTranslations.length > 0;
}

export function hasStatus(
	entry: EntrySummary,
	status: EntryFilterStatus,
	language?: string,
): boolean {
	switch (status) {
		case "changed":
		case "draft": {
			return entry.status === status;
		}

		case "invalid": {
			return !entry.isValid;
		}

		case "untranslated": {
			return isUntranslated(entry, language);
		}
	}
}

/** Entries whose label, or id, has all words of the query, in any order. */
export function filterEntries(
	entries: ReadonlyArray<EntrySummary>,
	filter: EntryFilter,
	language?: string,
): Array<EntrySummary> {
	const { status } = filter;
	const words = normalize(filter.query).split(/\s+/).filter(Boolean);

	return entries.filter((entry) => {
		if (status != null && !hasStatus(entry, status, language)) {
			return false;
		}

		const text = normalize(`${entry.label} ${entry.id}`);

		return words.every((word) => text.includes(word));
	});
}

/** From the query of a url, which may have any values. */
export function parseEntryFilter(search: string): EntryFilter {
	const params = new URLSearchParams(search);
	const status = params.get("status");

	return {
		query: params.get("q") ?? "",
		status: entryFilterStatuses.find((name) => name === status),
	};
}

/** Adds the filter to the query of a url, and keeps everything else in it. */
export function addEntryFilter(search: string, filter: EntryFilter): string {
	const params = new URLSearchParams(search);
	const query = filter.query.trim();

	for (const [name, value] of [
		["q", query],
		["status", filter.status],
	] as const) {
		if (value != null && value !== "") {
			params.set(name, value);
		} else {
			params.delete(name);
		}
	}

	const result = params.toString();

	return result !== "" ? `?${result}` : "";
}
