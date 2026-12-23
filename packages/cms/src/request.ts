/** What the cms needs to know about a request, provided by the adapter for the framework. */

export interface CookieOptions {
	httpOnly?: boolean;
	/** In seconds. */
	maxAge?: number;
	path?: string;
	sameSite?: "lax" | "none" | "strict";
	secure?: boolean;
}

export interface CookieStore {
	get: (name: string) => string | undefined;
	set: (name: string, value: string, options: CookieOptions) => void;
	/** Needs the options the cookie was set with. */
	delete: (name: string, options: CookieOptions) => void;
}

/** Removes cached pages, or data, with any of the given tags. Does nothing when caching is disabled. */
export type InvalidateTags = (tags: Array<string>) => Promise<void>;

export interface RequestContext {
	request: Request;
	url: URL;
	cookies: CookieStore;
	invalidate: InvalidateTags;
	/** For errors which are not shown to the user in detail. */
	logError: (message: string) => void;
}

/** Without a body, unlike `Response.redirect()` with mutable headers, and for relative urls. */
export function redirect(location: string): Response {
	return new Response(null, { status: 302, headers: { location } });
}

export function isPathWithin(pathname: string, prefix: string): boolean {
	return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
