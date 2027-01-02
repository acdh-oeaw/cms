import { cookies } from "next/headers.js";
import { connection } from "next/server.js";

import type { Session } from "../auth/sessions.ts";
import type { Cms } from "../cms.ts";
import type { CookieStore } from "../request.ts";

/** Set by next.js in draft mode. */
export const draftModeCookie = "__prerender_bypass";

/** Only route handlers can change cookies. */
function ignore(): void {
	/** The session is checked with every request, so a cookie which is no longer valid can stay. */
}

export function createReadOnlyCookieStore(store: {
	get: (name: string) => { value: string } | undefined;
}): CookieStore {
	return { get: (name) => store.get(name)?.value, set: ignore, delete: ignore };
}

/** The signed-in user, e.g. for pages of the app itself below `/admin`. Call it before loading any data. */
export async function getSession(cms: Pick<Cms, "getAuth">): Promise<Session | undefined> {
	/**
	 * First, since this is where prerendering stops: secrets for auth are not needed at build time. Next.js also prerenders
	 * pages for links, where cookies are available, but requests never complete. Others could then wait for these, since the
	 * storage shares requests.
	 */
	await connection();

	const store = await cookies();

	return cms.getAuth().getSession(createReadOnlyCookieStore(store));
}
