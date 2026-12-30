import type { RequestEvent } from "nuxt/schema";
import { getRequestURL, sendRedirect } from "nuxt/server";

import { apiPaths } from "../api.ts";
import type { Cms } from "../cms.ts";
import { isPathWithin } from "../request.ts";
import { getSession, isPreview, setPrivate } from "./request.ts";

/**
 * Sends visitors without a session to the sign-in page, for the admin ui, and previews. The api routes, which these pages
 * get their data from, check the session themselves. Returns the response, if there is one.
 */
export async function guard(
	cms: Pick<Cms, "config" | "getAuth">,
	event: RequestEvent,
): Promise<string | undefined> {
	const { pathname, search } = getRequestURL(event);

	if (["/api", "/_nuxt", ...apiPaths].some((path) => isPathWithin(pathname, path))) {
		return undefined;
	}

	const { previewPath } = cms.config;

	if (
		!isPathWithin(pathname, "/admin") &&
		!isPreview(event) &&
		/** Pages below the path are only for previews, so they need a session without the parameter too. */
		!(previewPath != null && isPathWithin(pathname, previewPath))
	) {
		return undefined;
	}

	setPrivate(event);

	if (!isPathWithin(pathname, "/admin/login") && (await getSession(cms, event)) == null) {
		return sendRedirect(event, `/admin/login?returnTo=${encodeURIComponent(pathname + search)}`);
	}

	return undefined;
}
