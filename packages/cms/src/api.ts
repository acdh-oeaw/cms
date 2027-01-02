import { handleCallback, login, logout } from "./auth/api.ts";
import { createErrorResponse } from "./api-errors.ts";
import type { Session } from "./auth/sessions.ts";
import type { Cms } from "./cms.ts";
import { createCommentHandlers } from "./comment-api.ts";
import { getDeploymentStatus } from "./deployment-api.ts";
import { createEntryHandlers, getEntryUsages } from "./entry-api.ts";
import { createHistoryHandlers } from "./history-api.ts";
import { handleRateLimits } from "./http.ts";
import { getLogger } from "./logger.ts";
import { completeUpload, createUpload, receiveUpload, serveFile } from "./media-api.ts";
import { type RequestContext, isPathWithin } from "./request.ts";
import type { EntryTarget } from "./target.ts";

/** All paths which must be routed to the handler, for adapters. */
export const apiPaths = ["/api/cms", "/api/webhooks", "/media"] as const;

type Params = Readonly<Record<string, string>>;

type Handler<TArgs extends Array<unknown> = []> = (
	context: RequestContext,
	params: Params,
	...args: TArgs
) => Promise<Response> | Response;

interface Routes<THandler> {
	/** By path pattern, and http method. */
	[pattern: string]: Readonly<Partial<Record<"DELETE" | "GET" | "POST" | "PUT", THandler>>>;
}

/** Returns `undefined` for a path which does not match, or is not encoded correctly. */
function matchPath(pattern: string, pathname: string): Params | undefined {
	const expected = pattern.split("/");
	const actual = pathname.replace(/\/$/, "").split("/");

	if (expected.length !== actual.length) {
		return undefined;
	}

	const params: Record<string, string> = {};

	for (const [index, segment] of expected.entries()) {
		const value = actual[index]!;

		if (!segment.startsWith(":")) {
			if (segment !== value) {
				return undefined;
			}

			continue;
		}

		try {
			params[segment.slice(1)] = decodeURIComponent(value);
		} catch {
			return undefined;
		}
	}

	return params;
}

async function dispatch<TArgs extends Array<unknown>>(
	routes: Routes<Handler<TArgs>>,
	context: RequestContext,
	...args: TArgs
): Promise<Response | undefined> {
	const { request, url } = context;

	for (const [pattern, handlers] of Object.entries(routes)) {
		const params = matchPath(pattern, url.pathname);

		if (params == null) {
			continue;
		}

		const method = request.method === "HEAD" ? "GET" : request.method;

		if (!Object.hasOwn(handlers, method)) {
			return new Response(null, {
				status: 405,
				headers: { allow: Object.keys(handlers).join(", ") },
			});
		}

		const response = await handlers[method as keyof typeof handlers]!(context, params, ...args);

		return request.method === "HEAD" ? new Response(null, response) : response;
	}

	return undefined;
}

/**
 * Handles all requests to the cms api, for webhooks, and for uploaded files, see `apiPaths`. Independent of the
 * framework, and guards itself: adapters only need to call it, and must not cache its responses.
 */
export function createApiHandler(cms: Cms): (context: RequestContext) => Promise<Response> {
	const entries = createEntryHandlers(cms);
	const comments = createCommentHandlers(cms);
	const history = createHistoryHandlers(cms);

	function createEntryRoutes(
		path: string,
		getTarget: (params: Params) => EntryTarget,
	): Routes<Handler<[Session]>> {
		const handle =
			(name: keyof typeof entries): Handler<[Session]> =>
			(context, params, session) =>
				entries[name](context, { target: getTarget(params), session });
		const handleComment =
			(name: keyof typeof comments): Handler<[Session]> =>
			(context, params, session) =>
				comments[name](context, {
					target: getTarget(params),
					session,
					id: params.comment ?? "",
				});

		const handleHistory =
			(name: keyof typeof history): Handler<[Session]> =>
			(context, params) =>
				history[name](context, { target: getTarget(params), revision: params.revision ?? "" });

		return {
			[`${path}/draft`]: { PUT: handle("saveDraft"), DELETE: handle("discardDraft") },
			[`${path}/review`]: { POST: handle("requestReview"), DELETE: handle("withdrawReview") },
			[`${path}/review/approve`]: { POST: handle("approve") },
			[`${path}/review/request-changes`]: { POST: handle("requestChanges") },
			[`${path}/publish`]: { POST: handle("publish") },
			[`${path}/history`]: { GET: handleHistory("list") },
			[`${path}/history/:revision`]: { GET: handleHistory("read") },
			[`${path}/comments`]: { GET: handleComment("list"), POST: handleComment("add") },
			[`${path}/comments/:comment`]: { DELETE: handleComment("remove") },
			[`${path}/comments/:comment/resolve`]: {
				POST: handleComment("resolve"),
				DELETE: handleComment("reopen"),
			},
		};
	}

	const collectionEntry = "/api/cms/collections/:collection/entries/:id";
	const getCollectionTarget = (params: Params): EntryTarget => {
		return { kind: "collection", collection: params.collection!, id: params.id! };
	};

	const publicRoutes: Routes<Handler> = {
		"/api/cms/auth/login": { GET: (context) => login(cms, context) },
		"/api/cms/auth/callback": { GET: (context) => handleCallback(cms, context) },
		"/api/cms/auth/logout": { POST: (context) => logout(cms, context) },
		"/media/:id/:file": {
			GET(context, params) {
				const { headers, method } = context.request;

				return serveFile(cms, context, {
					id: params.id!,
					file: params.file!,
					/** Responses have no validator which `If-Range` could match, so the whole file is sent then. */
					range: method === "GET" && !headers.has("if-range") ? headers.get("range") : null,
				});
			},
		},
		/** Webhooks authenticate their requests themselves. */
		"/api/webhooks/:name": {
			POST(context, { name }) {
				const webhook = Object.hasOwn(cms.webhooks, name!) ? cms.webhooks[name!] : undefined;

				if (webhook == null) {
					return new Response("Webhook is not configured.", { status: 404 });
				}

				return webhook.handle({
					request: context.request,
					config: cms.config,
					invalidate: context.invalidate,
					onChange: cms.onChange,
					logger: getLogger(cms, context),
				});
			},
		},
	};

	const protectedRoutes: Routes<Handler<[Session]>> = {
		...createEntryRoutes(collectionEntry, getCollectionTarget),
		...createEntryRoutes("/api/cms/singletons/:singleton", (params) => {
			return { kind: "singleton", singleton: params.singleton! };
		}),
		/** Deletes the published entry, and its draft. */
		[collectionEntry]: {
			DELETE: (context, params, session) =>
				entries.remove(context, { target: getCollectionTarget(params), session }),
		},
		[`${collectionEntry}/usages`]: {
			GET: (_context, params) =>
				getEntryUsages(cms, { collection: params.collection!, id: params.id! }),
		},
		"/api/cms/deployments/:revision": {
			GET: (context, params) => getDeploymentStatus(cms, context, { revision: params.revision! }),
		},
		"/api/cms/media": {
			POST: (context, _params, session) => completeUpload(cms, context, { session }),
		},
		"/api/cms/media/uploads": {
			POST: (context, _params, session) => createUpload(cms, context, { session }),
		},
		"/api/cms/media/uploads/:token": {
			PUT: (context, params, session) =>
				receiveUpload(cms, context, { token: params.token!, session }),
		},
	};

	const siteOrigin = new URL(cms.baseUrl).origin;

	async function handleCmsRequest(context: RequestContext): Promise<Response | undefined> {
		const { request, url } = context;

		/**
		 * Defense in depth: json requests from other origins are already blocked by cors, and all by the `sameSite` session
		 * cookie. The configured site is accepted too, since behind a tls-terminating proxy the request url may be `http:`.
		 */
		if (request.method !== "GET" && request.method !== "HEAD") {
			const origin = request.headers.get("origin");

			if (origin == null || (origin !== url.origin && origin !== siteOrigin)) {
				return new Response("Cross-origin requests are not allowed.", { status: 403 });
			}
		}

		if (isPathWithin(url.pathname, "/api/cms/auth")) {
			return dispatch(publicRoutes, context);
		}

		const session = await cms.getAuth().getSession(context.cookies);

		if (session == null) {
			return createErrorResponse({ code: "not-signed-in" }, { status: 401 });
		}

		return dispatch(protectedRoutes, context, session);
	}

	async function handleRequest(context: RequestContext): Promise<Response> {
		if (!isPathWithin(context.url.pathname, "/api/cms")) {
			return (await dispatch(publicRoutes, context)) ?? new Response(null, { status: 404 });
		}

		const response = (await handleCmsRequest(context)) ?? new Response(null, { status: 404 });

		response.headers.set("x-robots-tag", "noindex");

		return response;
	}

	/** Around everything: also checking a session, and serving files, may read from the content storage. */
	return function handleApiRequest(context) {
		return handleRateLimits(() => handleRequest(context), { logger: getLogger(cms, context) });
	};
}
