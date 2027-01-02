import type { APIContext } from "astro";

import type { Cms } from "../cms.ts";
import type { Reader } from "../reader.ts";
import type { InvalidateTags } from "../request.ts";
import type { Config } from "../schema/config.ts";

/** Astro warns when the cache is used on a site which has none. */
export function setCache(
	context: Pick<APIContext, "cache">,
	...params: Parameters<APIContext["cache"]["set"]>
): void {
	if (context.cache.enabled) {
		context.cache.set(...params);
	}
}

/**
 * Creates a reader which tags the current response with everything it reads.
 *
 * It only adds tags, and leaves it to the app whether, and for how long, a page is cached - with `routeRules`, or
 * `Astro.cache.set()`. Tags alone do not enable caching, so a page stays uncached when it reads content after
 * `Astro.cache.set(false)`.
 */
export function createTaggedReader<TConfig extends Config>(
	cms: Pick<Cms<TConfig>, "createReader">,
	context: Pick<APIContext, "cache">,
): Reader<TConfig> {
	return cms.createReader({
		onRead(tags) {
			setCache(context, { tags });
		},
	});
}

export function createInvalidateTags(context: Pick<APIContext, "cache">): InvalidateTags {
	return async function invalidateTags(tags) {
		/** Caching is disabled in development, where `invalidate()` would throw. */
		if (context.cache.enabled) {
			await context.cache.invalidate({ tags });
		}
	};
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
