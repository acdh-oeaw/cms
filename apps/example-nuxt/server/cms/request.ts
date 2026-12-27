import type { CookieStore, Reader, Session } from "@acdh-oeaw/cms";
import type { H3Event } from "h3";

import type { config } from "../../shared/cms/config.ts";
import { cms } from "./server.ts";

/** What connects the cms to nitro. */

export function createCookieStore(event: H3Event): CookieStore {
	return {
		get: (name) => getCookie(event, name),
		set(name, value, options) {
			setCookie(event, name, value, options);
		},
		delete(name, options) {
			deleteCookie(event, name, options);
		},
	};
}

export function getSession(event: H3Event): Promise<Session | undefined> {
	return cms.getAuth().getSession(createCookieStore(event));
}

export function isPreview(event: H3Event): boolean {
	return getQuery(event).preview !== undefined;
}

/** For responses which depend on the session, or contain drafts. */
export function setPrivate(event: H3Event): void {
	setResponseHeaders(event, { "cache-control": "private, no-store", "x-robots-tag": "noindex" });
}

/**
 * Reads the content for a request: drafts with `?preview`, which needs a session, and what is published otherwise. This is
 * what protects drafts, since anyone can call the api of the site without its pages.
 *
 * Adds what is read to the `cache-tag` header of the response, for the cache of the page which asked for it.
 */
export async function getContent(event: H3Event): Promise<Reader<typeof config>> {
	if (!isPreview(event)) {
		return cms.createReader({
			onRead(tags) {
				appendResponseHeader(event, "cache-tag", tags.join(","));
			},
		});
	}

	setPrivate(event);

	if ((await getSession(event)) == null) {
		throw createError({ statusCode: 401 });
	}

	return cms.createPreviewReader(await cms.drafts.list());
}
