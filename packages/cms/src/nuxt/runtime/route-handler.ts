import { type EventHandler, defineEventHandler, getRequestURL, toWebRequest } from "h3";
import { cms } from "virtual:acdh-cms/server";

import { createApiHandler } from "../../api.ts";
import { createCookieStore } from "../request.ts";
import { invalidateTags } from "./page-cache.ts";

const handle = createApiHandler(cms);

/** Handles all requests to the cms, see `apiPaths`. */
const routeHandler: EventHandler = defineEventHandler((event) => {
	return handle({
		request: toWebRequest(event),
		url: getRequestURL(event),
		cookies: createCookieStore(event),
		/** Does nothing if the page cache is disabled. */
		invalidate: invalidateTags,
	});
});

export default routeHandler;
