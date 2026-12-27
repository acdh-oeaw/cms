import { type PageResponse, cachePage, getCachedPage } from "../cms/page-cache.ts";

/** Not in development, where content can be edited on disk. */
export default defineNitroPlugin((nitro) => {
	if (import.meta.dev) {
		return;
	}

	const cached = new WeakSet<object>();

	nitro.hooks.hook("render:before", (context) => {
		const response = getCachedPage(context.event);

		if (response != null) {
			context.response = { ...response };
			cached.add(context.event);
		}
	});

	nitro.hooks.hook("render:response", (response, { event }) => {
		if (!cached.has(event)) {
			cachePage(event, response as PageResponse);
		}
	});
});
