import { onBeforeUnmount, onMounted, shallowRef } from "vue";
import {
	type EntryFilter,
	parseEntryFilter,
	saveEntryFilter,
} from "../../admin/shared/entry-list.ts";

/**
 * The filter of a list, which is kept in the url. The server does not know it, so the list is filtered once the page is
 * mounted.
 */
export function useEntryFilter() {
	const filter = shallowRef<EntryFilter>({ query: "" });
	const isMounted = shallowRef(false);
	let cancel: (() => void) | undefined;

	function setFilter(value: EntryFilter): void {
		filter.value = value;
		cancel?.();
		cancel = saveEntryFilter(value);
	}

	onMounted(() => {
		filter.value = parseEntryFilter(window.location.search);
		isMounted.value = true;
	});

	onBeforeUnmount(() => {
		cancel?.();
	});

	return { filter, setFilter, isMounted };
}
