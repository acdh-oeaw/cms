import { apiPaths } from "@acdh-oeaw/cms";

import { getSession, isPreview, setPrivate } from "../cms/request.ts";

function isWithin(pathname: string, path: string): boolean {
	return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * Sends visitors without a session to the sign-in page, for the admin ui, and previews. The api routes, which these pages
 * get their data from, check the session themselves.
 */
export default defineEventHandler(async (event) => {
	const { pathname, search } = getRequestURL(event);

	if (["/api", "/_nuxt", ...apiPaths].some((path) => isWithin(pathname, path))) {
		return;
	}

	const isAdmin = isWithin(pathname, "/admin");

	if (!isAdmin && !isPreview(event)) {
		return;
	}

	setPrivate(event);

	if ((await getSession(event)) == null && !isWithin(pathname, "/admin/login")) {
		await sendRedirect(event, `/admin/login?returnTo=${encodeURIComponent(pathname + search)}`);
	}
});
