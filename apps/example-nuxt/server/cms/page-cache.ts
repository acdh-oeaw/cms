import type { H3Event } from "h3";

/**
 * Keeps rendered pages in memory, until the content they show changes. Nitro's own cache, i.e. `routeRules`, cannot remove
 * pages by what they show, and lets browsers keep them for as long as the server does.
 *
 * Every instance of the server has its own. With more than one, all of them need to know about changes, e.g. with a
 * webhook for each, or a shared storage.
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

declare module "h3" {
	interface H3EventContext {
		/** What the page shows. Set in `app/composables/use-content.ts`. */
		cacheTags?: Set<string>;
		/** Set if anything on the page must not be cached, e.g. drafts. */
		isUncacheable?: boolean;
	}
}

/** A safety net, since publishing removes pages right away. */
const maxAge = 24 * 60 * 60 * 1000;
/** The same page can have several urls, e.g. with encoded characters, so this could otherwise grow without limit. */
const maxPages = 1000;

const pages = new Map<string, CachedPage>();
/** Pages which are rendered while content changes may show the previous version, and are not kept. */
let changes = 0;
const changesAtStart = new WeakMap<H3Event, number>();

/** Without a query: no page depends on one, except for previews, and the search, which must not be cached. */
function getKey(event: H3Event): string | undefined {
	const { pathname, search } = getRequestURL(event);

	return event.method === "GET" && search === "" ? pathname : undefined;
}

export function getCachedPage(event: H3Event): PageResponse | undefined {
	changesAtStart.set(event, changes);

	const key = getKey(event);
	const page = key != null ? pages.get(key) : undefined;

	return page != null && page.expires > Date.now() ? page.response : undefined;
}

export function cachePage(event: H3Event, response: PageResponse): void {
	const key = getKey(event);
	const { cacheTags, isUncacheable = false } = event.context;

	if (
		key == null ||
		isUncacheable ||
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
