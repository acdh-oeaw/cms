import { useEffect, useState, useSyncExternalStore } from "react";

import { type EntryFilter, addEntryFilter, parseEntryFilter } from "../shared/entry-filter.ts";

function subscribe(): () => void {
	return () => {
		/** Only read once: from then on, the filter is kept in the state. */
	};
}

/**
 * The filter of a list, which is kept in the url, so that it is still there after going back from an entry, and can be shared.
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

	useEffect(() => {
		if (changed == null) {
			return undefined;
		}

		/** Not with every key: browsers limit how often the url can change. */
		const timer = setTimeout(() => {
			const { pathname, search, hash } = window.location;

			window.history.replaceState(
				window.history.state,
				"",
				`${pathname}${addEntryFilter(search, changed)}${hash}`,
			);
		}, 300);

		return () => {
			clearTimeout(timer);
		};
	}, [changed]);

	return { filter, setFilter, isHydrated };
}
