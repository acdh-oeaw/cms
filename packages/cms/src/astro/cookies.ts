import type { APIContext } from "astro";

import type { CookieStore } from "../request.ts";

export function createCookieStore(context: Pick<APIContext, "cookies">): CookieStore {
	const { cookies } = context;

	return {
		get: (name) => cookies.get(name)?.value,
		set(name, value, options) {
			cookies.set(name, value, options);
		},
		delete(name, options) {
			cookies.delete(name, options);
		},
	};
}
