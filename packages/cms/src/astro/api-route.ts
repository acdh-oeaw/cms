import { inspect } from "node:util";

import type { APIRoute } from "astro";
import { cms } from "virtual:acdh-cms/server";

import { createApiHandler } from "../api.ts";
import { createInvalidateTags, setCache } from "./cache.ts";
import { createCookieStore } from "./cookies.ts";

const handle = createApiHandler(cms);

export const ALL: APIRoute = (context) => {
	/** Also without the middleware, which may be disabled. */
	setCache(context, false);

	return handle({
		request: context.request,
		url: context.url,
		cookies: createCookieStore(context),
		invalidate: createInvalidateTags(context),
		/** Astro's logger only takes text. */
		logger: {
			error(message, error) {
				context.logger.error(`${message} ${inspect(error)}`);
			},
			warn(message, error) {
				context.logger.warn(`${message} ${inspect(error)}`);
			},
		},
	});
};
