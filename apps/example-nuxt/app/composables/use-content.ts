import type { H3Event } from "h3";

/** Tells the cache what the page shows, see `server/cms/page-cache.ts`. */
function addCacheInfo(event: H3Event, headers: Headers): void {
	event.context.cacheTags ??= new Set();

	for (const tag of headers.get("cache-tag")?.split(/, */) ?? []) {
		event.context.cacheTags.add(tag);
	}

	if (headers.get("cache-control")?.includes("no-store") === true) {
		event.context.isUncacheable = true;
	}
}

/**
 * Loads the data for a page, or component, from the api of the site, in `server/api/content`. Passes on `?preview`, and
 * shows the error page if it fails, e.g. because there is no such entry.
 */
export async function useContent<T>(path: string, query: Record<string, unknown> = {}) {
	const { preview } = useRoute().query;
	/** Only on the server. */
	const event = useRequestEvent();
	const { data, error } = await useFetch<T>(`/api/content/${path}`, {
		query: { ...query, preview: preview !== undefined ? "" : undefined },
		onResponse({ response }) {
			if (event != null) {
				addCacheInfo(event, response.headers);
			}
		},
	});

	if (error.value != null) {
		throw createError({ status: error.value.status ?? 500, fatal: true });
	}

	return data as Ref<T>;
}
