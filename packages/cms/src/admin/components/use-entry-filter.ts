import { useEffect, useState, useSyncExternalStore } from "react";

import { type EntryFilter, parseEntryFilter, saveEntryFilter } from "../shared/entry-list.ts";

function subscribe(): () => void {
	return () => {
		/** Only read once: from then on, the filter is kept in the state. */
	};
}

/**
 * The filter of a list, which is kept in the url, see `saveEntryFilter()`.
 * The server does not know it, so the list is filtered once the page is hydrated.
 */
export function useEntryFilter(): {
	filter: EntryFilter;
	setFilter: (filter: EntryFilter) => void;
	isHydrated: boolean;
} {
	const isHydrated = useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	);
	const [changed, setFilter] = useState<EntryFilter>();
	const filter = changed ?? parseEntryFilter(isHydrated ? window.location.search : "");

	useEffect(() => (changed != null ? saveEntryFilter(changed) : undefined), [changed]);

	return { filter, setFilter, isHydrated };
}
