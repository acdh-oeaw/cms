import { type H3Event, getRequestURL, sendRedirect } from "h3";

import { apiPaths } from "../api.ts";
import type { Cms } from "../cms.ts";
import { isPathWithin } from "../request.ts";
import { getSession, isPreview, setPrivate } from "./request.ts";

/**
 * Sends visitors without a session to the sign-in page, for the admin ui, and previews. The api routes, which these pages
 * get their data from, check the session themselves.
 */
export async function guard(cms: Pick<Cms, "config" | "getAuth">, event: H3Event): Promise<void> {
	const { pathname, search } = getRequestURL(event);

	if (["/api", "/_nuxt", ...apiPaths].some((path) => isPathWithin(pathname, path))) {
		return;
	}

	const { previewPath } = cms.config;

	if (
		!isPathWithin(pathname, "/admin") &&
		!isPreview(event) &&
		/** Pages below the path are only for previews, so they need a session without the parameter too. */
		!(previewPath != null && isPathWithin(pathname, previewPath))
	) {
		return;
	}

	setPrivate(event);

	if (!isPathWithin(pathname, "/admin/login") && (await getSession(cms, event)) == null) {
		await sendRedirect(event, `/admin/login?returnTo=${encodeURIComponent(pathname + search)}`);
	}
}
