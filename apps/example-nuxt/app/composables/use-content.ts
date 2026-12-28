import { collectCacheTags } from "@acdh-oeaw/cms/nuxt/cache";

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
				collectCacheTags(event, response.headers);
			}
		},
	});

	if (error.value != null) {
		throw createError({ status: error.value.status ?? 500, fatal: true });
	}

	return data as Ref<T>;
}
