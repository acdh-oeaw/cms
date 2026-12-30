import type { RequestEvent } from "nuxt/schema";
import { getRequestURL } from "nuxt/server";

/** For the types of the event's context. */
import type {} from "../cache.ts";

/**
 * Keeps rendered pages in memory, until the content they show changes. Nitro's own cache, i.e. `routeRules`, cannot remove
 * pages by what they show, and lets browsers keep them for as long as the server does.
 */

export interface PageResponse {
	body?: unknown;
	statusCode?: number;
	statusMessage?: string;
	headers?: Record<string, string>;
}

interface CachedPage {
	response: PageResponse;
	tags: ReadonlySet<string>;
	expires: number;
}

/** A safety net, since publishing removes pages right away. */
const maxAge = 24 * 60 * 60 * 1000;
/** The same page can have several urls, e.g. with encoded characters, so this could otherwise grow without limit. */
const maxPages = 1000;

const pages = new Map<string, CachedPage>();
/** Pages which are rendered while content changes may show the previous version, and are not kept. */
let changes = 0;
const changesAtStart = new WeakMap<RequestEvent, number>();

/** Without a query, which previews have, and pages may depend on, e.g. a search. */
function getKey(event: RequestEvent): string | undefined {
	const { pathname, search } = getRequestURL(event);

	return event.req.method === "GET" && search === "" ? pathname : undefined;
}

export function getCachedPage(event: RequestEvent): PageResponse | undefined {
	changesAtStart.set(event, changes);

	const key = getKey(event);
	const page = key != null ? pages.get(key) : undefined;

	return page != null && page.expires > Date.now() ? page.response : undefined;
}

export function cachePage(event: RequestEvent, response: PageResponse): void {
	const key = getKey(event);
	const { cacheTags, isUncacheable = false } = event.context;

	if (
		key == null ||
		isUncacheable ||
		/** Set by the middleware. */
		event.res.headers.get("cache-control")?.includes("no-store") === true ||
		/** Pages which show no content, e.g. of the admin ui. */
		cacheTags == null ||
		(response.statusCode ?? 200) !== 200 ||
		changesAtStart.get(event) !== changes
	) {
		return;
	}

	pages.delete(key);

	if (pages.size >= maxPages) {
		pages.delete(pages.keys().next().value!);
	}

	pages.set(key, { response: { ...response }, tags: cacheTags, expires: Date.now() + maxAge });
}

/** Called by the cms when content was published, or changed in the repository. */
export function invalidateTags(tags: ReadonlyArray<string>): Promise<void> {
	changes += 1;

	for (const [key, page] of pages) {
		if (tags.some((tag) => page.tags.has(tag))) {
			pages.delete(key);
		}
	}

	return Promise.resolve();
}
