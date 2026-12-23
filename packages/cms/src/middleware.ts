import type { MiddlewareHandler } from "astro";

import type { Cms } from "./cms.ts";

/** Set when rendering a public page with drafts, see `?preview`. */
export interface Preview {
	/** The number of drafts. */
	drafts: number;
	/** The url of the same page, without drafts. */
	exitUrl: string;
}

function isPathWithin(pathname: string, prefix: string): boolean {
	return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Astro streams pages: `next()` returns once the page's frontmatter has run, and the cache reads the page's tags from
 * its headers right then - before components, e.g. `cms-image.astro`, have read, and tagged, their content. Such a page
 * would not be invalidated when e.g. an image is replaced in the media library. Buffering renders the whole page
 * first.
 *
 * Empty bodies stay empty, e.g. for apps which render their own 404 page.
 */
async function renderFully(response: Response): Promise<Response> {
	if (response.body == null) {
		return response;
	}

	return new Response(await response.arrayBuffer(), response);
}

/**
 * Ensures that a response is never cached, whatever the page does: `cache.set()` enables caching again after
 * `cache.set(false)`, so this needs to have the last word. The page must be fully rendered by then, since its
 * components could otherwise still call `cache.set()`.
 */
async function renderUncached(
	context: Parameters<MiddlewareHandler>[0],
	next: Parameters<MiddlewareHandler>[1],
): Promise<Response> {
	const response = await renderFully(await next());

	context.cache.set(false);

	return response;
}

/** Reachable without a session: the sign-in page, and the sign-in flow. */
const publicAdminPaths = ["/admin/login", "/api/cms/auth"];

/**
 * Renders a public page with all drafts, for signed-in editors. Preview urls differ from public urls by the `preview`
 * query parameter, which is part of the cache key - and preview responses are never cached either, so a preview can
 * never be served to the public. Only the session decides who may preview, so the parameter needs no value.
 */
async function preview(
	cms: Cms,
	context: Parameters<MiddlewareHandler>[0],
	next: Parameters<MiddlewareHandler>[1],
): Promise<Response> {
	/** Discards `routeRules`, also for the redirect. */
	context.cache.set(false);

	const session = await cms.getAuth().getSession(context);

	if (session == null) {
		return context.redirect(
			`/admin/login?returnTo=${encodeURIComponent(context.url.pathname + context.url.search)}`,
		);
	}

	const exitUrl = new URL(context.url);
	exitUrl.searchParams.delete("preview");

	const drafts = await cms.drafts.list();

	context.locals.session = session;
	context.locals.content = cms.createPreviewReader(drafts);
	context.locals.preview = { drafts: drafts.length, exitUrl: exitUrl.pathname + exitUrl.search };

	const response = await renderUncached(context, next);

	response.headers.set("x-robots-tag", "noindex");

	return response;
}

/**
 * Creates the content reader for the request, guards admin and cms api routes, and renders previews. The integration
 * adds this as middleware - unless it is configured with `middleware: false`, e.g. to combine it with an app's own.
 *
 * The cms is loaded on demand, rather than imported: importing it runs the app's server module, which would make every
 * route fail when the configuration is broken - including e.g. health checks, for which an app may skip this.
 */
export const onRequest: MiddlewareHandler = async (context, next) => {
	const { cms } = await import("virtual:acdh-cms/server");

	return handleRequest(cms, context, next);
};

export async function handleRequest(
	cms: Cms,
	context: Parameters<MiddlewareHandler>[0],
	next: Parameters<MiddlewareHandler>[1],
): Promise<Response> {
	const { pathname } = context.url;

	const isAdmin = isPathWithin(pathname, "/admin");
	const isApi = isPathWithin(pathname, "/api/cms");

	if (!isAdmin && !isApi) {
		if (context.url.searchParams.has("preview")) {
			return preview(cms, context, next);
		}

		/**
		 * Uploaded files are cached by browsers, or a cdn, see `routes/file.ts` - but a route rule which matches all paths
		 * would keep whole files in the server's memory too.
		 */
		if (isPathWithin(pathname, "/media")) {
			context.cache.set(false);
			context.locals.content = cms.createReader();

			return next();
		}

		/** Cheap to create: the content revision is only resolved on the first read. */
		context.locals.content = cms.createTaggedReader(context);

		const response = await renderFully(await next());

		/** An error may be gone with the next request, but would otherwise be served for as long as the page is cached. */
		if (response.status >= 500) {
			context.cache.set(false);
		}

		return response;
	}

	/**
	 * Responses depend on the session, so they must never be cached. Admin pages read the latest content,
	 * untagged.
	 */
	context.cache.set(false);
	context.locals.content = cms.createReader();

	/**
	 * Defense in depth: json requests from other origins are already blocked by cors, form posts by
	 * `security.checkOrigin`, and both by the `sameSite` session cookie. The configured site is accepted too, since
	 * behind a tls-terminating proxy the request url may be `http:`.
	 */
	if (context.request.method !== "GET") {
		const origin = context.request.headers.get("origin");

		if (origin == null || (origin !== context.url.origin && origin !== context.site?.origin)) {
			return new Response("Cross-origin requests are not allowed.", { status: 403 });
		}
	}

	context.locals.session = await cms.getAuth().getSession(context);

	if (
		context.locals.session == null &&
		!publicAdminPaths.some((path) => isPathWithin(pathname, path))
	) {
		if (isApi) {
			return Response.json({ message: "Not signed in." }, { status: 401 });
		}

		return context.redirect(
			`/admin/login?returnTo=${encodeURIComponent(pathname + context.url.search)}`,
		);
	}

	const response = await renderUncached(context, next);

	response.headers.set("x-robots-tag", "noindex");

	return response;
}
