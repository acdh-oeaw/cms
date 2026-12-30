import type { RequestEvent } from "nuxt/schema";
import { createError, getQuery } from "nuxt/server";

import { setPrivate } from "../request.ts";

/** The page of the admin ui which data is loaded for, from `?url`. The response depends on the session. */
export function getPageUrl(event: RequestEvent): URL {
	setPrivate(event);

	const { url } = getQuery(event);

	if (typeof url !== "string" || !URL.canParse(url, "http://localhost")) {
		throw createError({ status: 400 });
	}

	return new URL(url, "http://localhost");
}
