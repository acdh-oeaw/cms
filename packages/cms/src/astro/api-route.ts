import type { APIRoute } from "astro";
import { cms } from "virtual:acdh-cms/server";

import { createApiHandler } from "../api.ts";
import { createInvalidateTags } from "./cache.ts";
import { createCookieStore } from "./cookies.ts";

const handle = createApiHandler(cms);

export const ALL: APIRoute = (context) => {
	/** Also without the middleware, which may be disabled. */
	context.cache.set(false);

	return handle({
		request: context.request,
		url: context.url,
		cookies: createCookieStore(context),
		invalidate: createInvalidateTags(context),
		logError(message) {
			context.logger.error(message);
		},
	});
};
