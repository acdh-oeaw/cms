import type { MiddlewareHandler } from "astro";

import type { Cms } from "../cms.ts";
import { apiPaths } from "../api.ts";
import { isPathWithin } from "../request.ts";
import { getPublicPath } from "../schema/preview.ts";
import { createTaggedReader, setCache } from "./cache.ts";
import { createCookieStore } from "./cookies.ts";

/** Set when rendering a public page with drafts, see `?preview`. */
export interface Preview {
	/** The number of drafts. */
	drafts: number;
	/** The url of the same page, without drafts. */
	exitUrl: string;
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

	setCache(context, false);

	return response;
}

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
	setCache(context, false);

	const session = await cms.getAuth().getSession(createCookieStore(context));

	if (session == null) {
		return context.redirect(
			`/admin/login?returnTo=${encodeURIComponent(context.url.pathname + context.url.search)}`,
		);
	}

	const exitUrl = new URL(context.url);
	exitUrl.searchParams.delete("preview");
	exitUrl.pathname = getPublicPath(cms.config, exitUrl.pathname);

	const drafts = await cms.drafts.list();

	context.locals.session = session;
	context.locals.content = cms.createPreviewReader(drafts);
	context.locals.preview = { drafts: drafts.length, exitUrl: exitUrl.pathname + exitUrl.search };

	const response = await renderUncached(context, next);

	response.headers.set("x-robots-tag", "noindex");

	return response;
}

/**
 * Creates the content reader for the request, guards admin pages, and renders previews. The integration adds this as
 * middleware - unless it is configured with `middleware: false`, e.g. to combine it with an app's own.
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
	const { pathname, search, searchParams } = context.url;

	/**
	 * The api guards itself. Its responses depend on the session, and uploaded files are cached by browsers, or a cdn - a
	 * route rule which matches all paths would keep whole files in the server's memory too.
	 */
	if (apiPaths.some((path) => isPathWithin(pathname, path))) {
		setCache(context, false);
		context.locals.content = cms.createReader();

		return next();
	}

	if (isPathWithin(pathname, "/admin")) {
		/**
		 * Responses depend on the session, so they must never be cached. Admin pages read the latest content, untagged.
		 */
		setCache(context, false);
		context.locals.content = cms.createReader();
		context.locals.session = await cms.getAuth().getSession(createCookieStore(context));

		if (context.locals.session == null && !isPathWithin(pathname, "/admin/login")) {
			return context.redirect(`/admin/login?returnTo=${encodeURIComponent(pathname + search)}`);
		}

		const response = await renderUncached(context, next);

		response.headers.set("x-robots-tag", "noindex");

		return response;
	}

	const { previewPath } = cms.config;

	/** Pages below the path are only for previews, so they need a session without the parameter too. */
	if (searchParams.has("preview") || (previewPath != null && isPathWithin(pathname, previewPath))) {
		return preview(cms, context, next);
	}

	/** Cheap to create: the content revision is only resolved on the first read. */
	context.locals.content = createTaggedReader(cms, context);

	const response = await renderFully(await next());

	/** An error may be gone with the next request, but would otherwise be served for as long as the page is cached. */
	if (response.status >= 500) {
		setCache(context, false);
	}

	return response;
}
