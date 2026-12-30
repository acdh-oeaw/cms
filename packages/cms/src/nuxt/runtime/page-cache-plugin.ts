import type { RequestEvent } from "nuxt/schema";

import { type PageResponse, cachePage, getCachedPage } from "./page-cache.ts";

interface RenderContext {
	event: RequestEvent;
	response?: PageResponse;
}

/** Only what is used here, since nitro is a dependency of nuxt, whose types do not resolve from this package. */
interface NitroApp {
	hooks: {
		hook: ((name: "render:before", callback: (context: RenderContext) => void) => unknown) &
			((
				name: "render:response",
				callback: (response: PageResponse, context: { event: RequestEvent }) => void,
			) => unknown);
	};
}

export default function pageCachePlugin(nitro: NitroApp): void {
	const cached = new WeakSet<RequestEvent>();

	nitro.hooks.hook("render:before", (context) => {
		const response = getCachedPage(context.event);

		if (response != null) {
			context.response = { ...response };
			cached.add(context.event);
		}
	});

	nitro.hooks.hook("render:response", (response, { event }) => {
		if (!cached.has(event)) {
			cachePage(event, response);
		}
	});
}
