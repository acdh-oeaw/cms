import { revalidateTag } from "next/cache.js";
import { cookies, draftMode } from "next/headers.js";
import { after } from "next/server.js";

import { createApiHandler } from "../api.ts";
import { getSafeReturnTo } from "../auth/return-to.ts";
import { defaultRepeatAfter } from "../cache.ts";
import type { Cms } from "../cms.ts";
import { redirect } from "../request.ts";
import { getSession } from "./session.ts";

/** Editors expect to see what they published, instead of the previous version once more. */
function invalidateTags(tags: ReadonlyArray<string>): void {
	for (const tag of tags) {
		revalidateTag(tag, { expire: 0 });
	}
}

type RouteHandler = (request: Request) => Promise<Response>;

/**
 * Handles all requests to the cms: export the methods from the routes `app/api/cms/[...path]/route.ts`,
 * `app/api/webhooks/[...path]/route.ts`, and `app/media/[...path]/route.ts`.
 */
export function createRouteHandlers(
	cms: Cms,
): Record<"DELETE" | "GET" | "HEAD" | "POST" | "PUT", RouteHandler> {
	const handleApiRequest = createApiHandler(cms);

	async function handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		/** Also ensures that responses are never prerendered. */
		const store = await cookies();

		/** Previews are specific to next.js, see `createProxy()`. */
		if (request.method === "GET" && url.pathname === "/api/cms/preview") {
			const returnTo = getSafeReturnTo(url.searchParams.get("returnTo"), "/");

			if ((await getSession(cms)) == null) {
				return redirect(`/admin/login?returnTo=${encodeURIComponent(returnTo)}`);
			}

			(await draftMode()).enable();

			return redirect(returnTo);
		}

		if (request.method === "GET" && url.pathname === "/api/cms/preview/exit") {
			(await draftMode()).disable();

			return redirect(getSafeReturnTo(url.searchParams.get("returnTo"), "/"));
		}

		if (request.method === "POST" && url.pathname === "/api/cms/auth/logout") {
			(await draftMode()).disable();
		}

		let isDone = false;

		const response = await handleApiRequest({
			request,
			url,
			cookies: {
				get: (name) => store.get(name)?.value,
				set(name, value, options) {
					store.set(name, value, options);
				},
				delete(name, options) {
					store.set(name, "", { ...options, maxAge: 0 });
				},
			},
			invalidate(tags) {
				/**
				 * A page which is being rendered during a change is cached with outdated content, so tags are invalidated again
				 * once it is done, see `invalidateWithRepeat()`. Next.js silently ignores calls after the response, unless they
				 * are in `after()`, so the second one is scheduled here.
				 */
				if (!isDone) {
					invalidateTags(tags);

					after(async () => {
						await new Promise((resolve) => {
							setTimeout(resolve, defaultRepeatAfter);
						});

						invalidateTags(tags);
					});
				}

				return Promise.resolve();
			},
			logError(message) {
				// oxlint-disable-next-line no-console
				console.error(message);
			},
		});

		isDone = true;

		return response;
	}

	return { DELETE: handle, GET: handle, HEAD: handle, POST: handle, PUT: handle };
}
