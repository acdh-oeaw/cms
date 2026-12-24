import { createProxy } from "@acdh-oeaw/cms/next/proxy";
import type { NextRequest, NextResponse } from "next/server";
import createIntlProxy from "next-intl/middleware";

import { cms } from "./cms/server.ts";
import { routing } from "./i18n/routing.ts";

const cmsProxy = createProxy(cms);
const intlProxy = createIntlProxy(routing);

/** The proxy of the cms must run for all pages, and first: it ends previews for anyone who has signed out. */
export async function proxy(request: NextRequest): Promise<NextResponse> {
	const response = await cmsProxy(request);

	const isRedirect = !response.ok;
	/** Has no languages. */
	const isAdmin = /^\/admin(\/|$)/.test(request.nextUrl.pathname);

	return isRedirect || isAdmin ? response : intlProxy(request);
}

/** All pages, but neither api routes, nor files. */
export const config = { matcher: ["/((?!api/|media/|_next/|.*\\..*).*)"] };
