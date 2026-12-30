import type { RequestEvent } from "nuxt/schema";
import { createError, deleteCookie, getCookie, getQuery, setCookie } from "nuxt/server";

import type { Session } from "../auth/sessions.ts";
import type { Cms } from "../cms.ts";
import type { Reader } from "../reader.ts";
import type { CookieStore } from "../request.ts";
import type { Config } from "../schema/config.ts";

export function createCookieStore(event: RequestEvent): CookieStore {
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

/** The signed-in user, e.g. for api routes of the app itself. */
export function getSession(
	cms: Pick<Cms, "getAuth">,
	event: RequestEvent,
): Promise<Session | undefined> {
	return cms.getAuth().getSession(createCookieStore(event));
}

export function isPreview(event: RequestEvent): boolean {
	return getQuery(event).preview !== undefined;
}

/** For responses which depend on the session, or contain drafts. */
export function setPrivate(event: RequestEvent): void {
	event.res.headers.set("cache-control", "private, no-store");
	event.res.headers.set("x-robots-tag", "noindex");
}

/**
 * Creates the function which api routes of the site read content with: drafts with `?preview`, which needs a session, and
 * what is published otherwise. This is what protects drafts, since anyone can call the api without the pages of the site.
 *
 * Adds what is read to the `cache-tag` header of the response, for the page which asked for it, see `collectCacheTags()`.
 */
export function createGetContent<TConfig extends Config>(
	cms: Pick<Cms<TConfig>, "createPreviewReader" | "createReader" | "drafts" | "getAuth">,
): (event: RequestEvent) => Promise<Reader<TConfig>> {
	return async function getContent(event) {
		if (!isPreview(event)) {
			return cms.createReader({
				onRead(tags) {
					event.res.headers.append("cache-tag", tags.join(","));
				},
			});
		}

		setPrivate(event);

		if ((await getSession(cms, event)) == null) {
			throw createError({ status: 401 });
		}

		return cms.createPreviewReader(await cms.drafts.list());
	};
}
