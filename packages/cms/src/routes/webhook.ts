import type { APIRoute } from "astro";
import { cms } from "virtual:acdh-cms/server";

/** Receives changes made elsewhere, see `ContentWebhook`. */
export const POST: APIRoute = async (context) => {
	const name = context.params.webhook ?? "";
	const webhook = Object.hasOwn(cms.webhooks, name) ? cms.webhooks[name] : undefined;

	if (webhook == null) {
		return new Response("Webhook is not configured.", { status: 404 });
	}

	return webhook.handle({
		request: context.request,
		config: cms.config,
		async invalidate(tags) {
			/** Caching is disabled in development, where `invalidate()` would throw. */
			if (context.cache.enabled) {
				await context.cache.invalidate({ tags });
			}
		},
		onChange: cms.onChange,
	});
};
