import { createApiHandler } from "@acdh-oeaw/cms";

import { invalidateTags } from "./page-cache.ts";
import { createCookieStore } from "./request.ts";
import { cms } from "./server.ts";

const handle = createApiHandler(cms);

/** Handles all requests to the cms, see the routes which export it. */
export const routeHandler = defineEventHandler((event) => {
	return handle({
		request: toWebRequest(event),
		url: getRequestURL(event),
		cookies: createCookieStore(event),
		invalidate: invalidateTags,
	});
});
