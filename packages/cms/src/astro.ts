import type { APIContext } from "astro";

import { cacheTags } from "./cache.ts";
import { type Reader, createReader } from "./reader.ts";
import type { Config } from "./schema/config.ts";
import type { ContentStorage } from "./storage/types.ts";

/**
 * Creates a reader which tags the current response with everything it reads.
 *
 * It only adds tags, and leaves it to the app whether, and for how long, a page is cached - with `routeRules`, or
 * `Astro.cache.set()`. Tags alone do not enable caching, so a page stays uncached when it reads content after
 * `Astro.cache.set(false)`.
 */
export function createTaggedReader<TConfig extends Config>(params: {
	config: TConfig;
	storage: ContentStorage;
	context: Pick<APIContext, "cache">;
}): Reader<TConfig> {
	const { config, storage, context } = params;

	return createReader({
		config,
		storage,
		onRead(tags) {
			context.cache.set({ tags: [cacheTags.all, ...tags] });
		},
	});
}

/**
 * Limits how long the current page may be served from the cache, for content which changes with time - e.g. until
 * midnight, for a list of upcoming events. Unlike `Astro.cache.set({ maxAge })`, of which the last call wins, the
 * strictest limit wins, so every component can set its own.
 *
 * The limit includes the time a page is served stale while it re-renders, since it is wrong by then. Allow this with
 * `swr`, for content which may be a bit late, but should not depend on e.g. a slow api.
 *
 * Only shortens a `maxAge` which is already set, so it never enables caching.
 */
export function limitMaxAge(
	context: Pick<APIContext, "cache">,
	seconds: number,
	options: { swr?: number } = {},
): void {
	const { maxAge, swr = 0 } = context.cache.options;

	if (maxAge === undefined) {
		return;
	}

	const limitedMaxAge = Math.min(maxAge, seconds);
	const limitedTotal = Math.min(maxAge + swr, seconds + (options.swr ?? 0));

	context.cache.set({ maxAge: limitedMaxAge, swr: limitedTotal - limitedMaxAge });
}
