import { type NextRequest, NextResponse } from "next/server.js";

import type { Cms } from "../cms.ts";
import { isPathWithin } from "../request.ts";
import { createReadOnlyCookieStore, draftModeCookie } from "./session.ts";

/**
 * Creates the proxy, which
 *
 * - redirects to the sign-in page, for pages of the admin ui. These also check the session themselves.
 * - starts draft mode for urls with `?preview`, as linked in the admin ui.
 * - ends draft mode for anyone who is not signed in anymore, or has lost access. Components cannot check this, since cached
 *   ones cannot read cookies, so **without the proxy, drafts stay visible to them** until they close their browser.
 *
 * It must run for all pages, but not for api routes, for which next.js would limit the size of uploads.
 */
export function createProxy(
	cms: Pick<Cms, "getAuth">,
): (request: NextRequest) => Promise<NextResponse> {
	return async function proxy(request) {
		const { pathname, searchParams } = request.nextUrl;

		const isAdmin = isPathWithin(pathname, "/admin") && !isPathWithin(pathname, "/admin/login");
		const isPreview = searchParams.has("preview");
		const isDraftMode = request.cookies.has(draftModeCookie);

		/** Public pages do not depend on the session, and should not wait for it. */
		if (!isAdmin && !isPreview && !isDraftMode) {
			return NextResponse.next();
		}

		const session = await cms.getAuth().getSession(createReadOnlyCookieStore(request.cookies));

		function redirect(path: string, params: Record<string, string> = {}): NextResponse {
			const url = new URL(path, request.nextUrl);

			for (const [name, value] of Object.entries(params)) {
				url.searchParams.set(name, value);
			}

			const response = NextResponse.redirect(url);

			if (session == null) {
				response.cookies.delete(draftModeCookie);
			}

			return response;
		}

		if (isAdmin) {
			return session == null
				? redirect("/admin/login", { returnTo: pathname + request.nextUrl.search })
				: NextResponse.next();
		}

		if (isPreview) {
			const url = new URL(request.nextUrl);
			url.searchParams.delete("preview");

			return session == null
				? redirect("/admin/login", { returnTo: pathname + request.nextUrl.search })
				: redirect("/api/cms/preview", { returnTo: url.pathname + url.search });
		}

		return session == null ? redirect(pathname + request.nextUrl.search) : NextResponse.next();
	};
}
