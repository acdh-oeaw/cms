import type { RequestEvent } from "nuxt/schema";

declare module "nuxt/schema" {
	interface RequestEventContext {
		/** What the page shows, see `collectCacheTags()`. */
		cacheTags?: Set<string>;
		/** Set if anything on the page must not be cached, e.g. drafts. */
		isUncacheable?: boolean;
	}
}

/**
 * Tells the page cache what a page shows. Call it while rendering on the server, with the event of the page, from
 * `useRequestEvent()`, and the headers of every response from the api of the site which the page uses.
 */
export function collectCacheTags(event: Pick<RequestEvent, "context">, headers: Headers): void {
	const { context } = event;

	context.cacheTags ??= new Set();

	for (const tag of headers.get("cache-tag")?.split(/, */) ?? []) {
		context.cacheTags.add(tag);
	}

	if (headers.get("cache-control")?.includes("no-store") === true) {
		context.isUncacheable = true;
	}
}
