import { variantParams } from "../media/transform.ts";

/**
 * The query parameters which the cms reads. Apps which limit cache keys to certain query parameters - e.g. with
 * `memoryCache({ query: { include } })` - must include these, since the cache is looked up before a page is rendered:
 * `?preview`, for example, would otherwise be served the cached public page.
 */
export const cacheKeyQueryParams = [
	"preview",
	...variantParams,
	"code",
	"error",
	"returnTo",
	"state",
] as const;
