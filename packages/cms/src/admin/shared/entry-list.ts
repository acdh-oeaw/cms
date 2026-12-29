import type { CollectionProps } from "../page-props.ts";
import type { EntrySummary } from "../../summaries.ts";
import {
	type EntryFilter,
	type EntryFilterStatus,
	addEntryFilter,
	entryFilterStatuses,
	filterEntries,
	hasStatus,
	isUntranslated,
} from "./entry-filter.ts";

export {
	type EntryFilter,
	type EntryFilterStatus,
	addEntryFilter,
	parseEntryFilter,
} from "./entry-filter.ts";

export { getEntryUrl } from "./urls.ts";

/** What the page of a collection shows, without any ui, and for any framework. */
export interface EntryList {
	/** What matches the filter. In a language, entries which are not translated to it go last. */
	items: ReadonlyArray<{
		entry: EntrySummary;
		/** Where it is edited, in the same language. */
		href: string;
		/** To the language of the list, or to any language without one. */
		isUntranslated: boolean;
	}>;
	/** How many entries there are without the filter. */
	total: number;
	/** How many of them are translated to the language of the list. */
	translated: number;
	isFiltered: boolean;
	/** What the list can be filtered by: only what there is, and what is selected, e.g. in a shared url. */
	statuses: ReadonlyArray<{ status: EntryFilterStatus; count: number }>;
	/** The language the list is shown in, if any. */
	language: { id: string; label: string } | undefined;
	/** The list in a language, or in all of them, with the same filter. */
	getLanguageHref: (id: string | null) => string;
	newEntryHref: string;
}

function getLocaleSearch(id: string | null | undefined): string {
	return id != null ? `?locale=${encodeURIComponent(id)}` : "";
}

export function getEntryList(props: CollectionProps, filter: EntryFilter): EntryList {
	const url = `/admin/collections/${props.name}`;
	const language = props.languages.find((item) => item.isSelected);
	const search = getLocaleSearch(language?.id);

	const isMissing = (entry: EntrySummary): boolean =>
		language != null && isUntranslated(entry, language.label);
	const entries = props.entries.toSorted((a, b) => Number(isMissing(a)) - Number(isMissing(b)));

	return {
		items: filterEntries(entries, filter, language?.label).map((entry) => {
			return {
				entry,
				href: `${url}/entries/${entry.id}${search}`,
				isUntranslated: isUntranslated(entry, language?.label),
			};
		}),
		total: entries.length,
		translated: entries.filter((entry) => !isMissing(entry)).length,
		isFiltered: filter.query.trim() !== "" || filter.status != null,
		statuses: entryFilterStatuses
			.map((status) => {
				const { length } = entries.filter((entry) => hasStatus(entry, status, language?.label));

				return { status, count: length };
			})
			.filter((item) => item.count > 0 || item.status === filter.status),
		language: language != null ? { id: language.id, label: language.label } : undefined,
		getLanguageHref: (id) => `${url}${addEntryFilter(getLocaleSearch(id), filter)}`,
		newEntryHref: `${url}/new${search}`,
	};
}

/**
 * Keeps the filter in the url, so that it is still there after going back from an entry, and can be shared. Call it with
 * every change, and the function it returns before the next one, or when the list is gone. Read it with
 * `parseEntryFilter(window.location.search)`, in the browser only, since the server does not know it.
 */
export function saveEntryFilter(filter: EntryFilter): () => void {
	/** Not with every key: browsers limit how often the url can change. */
	const timer = setTimeout(() => {
		const { pathname, search, hash } = window.location;

		window.history.replaceState(
			window.history.state,
			"",
			`${pathname}${addEntryFilter(search, filter)}${hash}`,
		);
	}, 300);

	return () => {
		clearTimeout(timer);
	};
}
