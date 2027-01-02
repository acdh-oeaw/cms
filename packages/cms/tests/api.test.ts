import { expect, test } from "bun:test";

import { loadDashboard } from "../src/admin/pages.ts";
import { createApiHandler } from "../src/api.ts";
import { createAllowlistAuthorizer } from "../src/auth/authorizers.ts";
import type { AuthProvider } from "../src/auth/types.ts";
import { createCms } from "../src/cms.ts";
import { createMediaCollection } from "../src/shared/media-collection.ts";
import type { Deployments } from "../src/deployments/types.ts";
import type { CookieOptions } from "../src/request.ts";
import { collection, defineConfig, fields } from "../src/schema/index.ts";
import type { Logger } from "../src/logger.ts";
import { type ContentStorage, RateLimitError } from "../src/storage/types.ts";
import { createTestLogger } from "./helpers.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const origin = "https://example.org";

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { title: fields.text({ label: "Title" }) },
		}),
	},
});

function setup(
	options: { deployments?: Deployments; logger?: Logger; storage?: ContentStorage } = {},
) {
	/** Whoever is named in the callback's `code` signs in. */
	const provider: AuthProvider = {
		id: "custom",
		label: "Custom",
		createAuthorizationUrl({ state, redirectUri }) {
			return Promise.resolve(
				new URL(`https://id.example.org/?${String(new URLSearchParams({ state, redirectUri }))}`),
			);
		},
		handleCallback({ url }) {
			const login = url.searchParams.get("code")!;

			return login === "broken"
				? Promise.reject(new Error("broken"))
				: Promise.resolve({ provider: "custom", id: login, login, name: login, email: login });
		},
	};

	const cms = createCms({
		config,
		baseUrl: origin,
		storage: options.storage ?? createMemoryStorage(),
		logger: options.logger,
		deployments: options.deployments,
		auth: {
			provider,
			authorizer: createAllowlistAuthorizer({ editors: ["ed"], contributors: ["con"] }),
			secret: "s".repeat(32),
		},
		webhooks: {
			custom: {
				async handle({ invalidate }) {
					await invalidate(["webhook"]);

					return new Response("ok");
				},
			},
		},
	});

	const handle = createApiHandler(cms);
	const invalidated: Array<string> = [];
	const { logger, logs } = createTestLogger();

	/** A browser, with its own cookies. */
	function createBrowser() {
		const cookies = new Map<string, { value: string; options: CookieOptions }>();

		async function send(
			method: string,
			path: string,
			body?: unknown,
			headers: Record<string, string> = { origin },
		): Promise<Response> {
			const url = new URL(path, origin);

			return handle({
				request: new Request(url, {
					method,
					headers,
					body: body != null ? JSON.stringify(body) : undefined,
				}),
				url,
				cookies: {
					get: (name) => cookies.get(name)?.value,
					set(name, value, options) {
						cookies.set(name, { value, options });
					},
					delete(name) {
						cookies.delete(name);
					},
				},
				invalidate(tags) {
					invalidated.push(...tags);

					return Promise.resolve();
				},
				logger,
			});
		}

		async function signIn(code: string, query = ""): Promise<Response> {
			const started = await send("GET", "/api/cms/auth/login?returnTo=/admin/media");
			const state = new URL(started.headers.get("location")!).searchParams.get("state")!;

			return send("GET", `/api/cms/auth/callback?code=${code}&state=${state}${query}`);
		}

		return { cookies, send, signIn };
	}

	return { cms, createBrowser, invalidated, logs };
}

const entry = "/api/cms/collections/news/entries/a";

test("lets contributors save drafts, but only editors publish and delete", async () => {
	const { cms, createBrowser, invalidated } = setup();
	const contributor = createBrowser();
	const editor = createBrowser();

	await contributor.signIn("con");
	await editor.signIn("ed");

	const data = { title: "A" };
	const saved = await contributor.send("PUT", `${entry}/draft`, { data, revision: "0" });
	const { revision } = (await saved.json()) as { revision: string };

	expect(saved.status).toBe(200);
	expect(saved.headers.get("x-robots-tag")).toBe("noindex");

	const publish = [`${entry}/publish`, { data, revision }] as const;

	expect((await contributor.send("POST", ...publish)).status).toBe(403);
	expect((await contributor.send("DELETE", entry, { revision })).status).toBe(403);
	expect(await cms.createReader().list("news")).toEqual([]);
	expect(invalidated).toEqual([]);

	expect((await editor.send("POST", ...publish)).status).toBe(200);
	expect(await cms.createReader().list("news")).toEqual([{ collection: "news", id: "a", data }]);
	expect(invalidated).toEqual(["cms:collection:news", "cms:entry:news:a"]);
});

test("lets only editors decide on reviews, with a note if changes are needed", async () => {
	const { createBrowser } = setup();
	const contributor = createBrowser();
	const editor = createBrowser();
	await contributor.signIn("con");
	await editor.signIn("ed");

	const read = async (response: Response) =>
		(await response.json()) as { revision: string; review: unknown };
	const saved = await read(
		await contributor.send("PUT", `${entry}/draft`, { data: { title: "A" }, revision: "0" }),
	);
	const requested = await read(
		await contributor.send("POST", `${entry}/review`, { revision: saved.revision }),
	);
	const { revision } = requested;

	/** Without email addresses. */
	expect(requested.review).toEqual({
		status: "requested",
		requestedBy: "con",
		requestedAt: expect.any(String) as string,
	});

	const changes = [`${entry}/review/request-changes`, { revision, note: " Shorter. " }] as const;

	expect((await contributor.send("POST", ...changes)).status).toBe(403);
	expect((await contributor.send("POST", `${entry}/review/approve`, { revision })).status).toBe(
		403,
	);
	expect((await editor.send("POST", changes[0], { revision, note: " " })).status).toBe(400);

	const sentBack = await read(await editor.send("POST", ...changes));
	expect(sentBack.review).toMatchObject({
		status: "changes-requested",
		decidedBy: "ed",
		note: "Shorter.",
	});

	const approved = await read(
		await editor.send("POST", `${entry}/review/approve`, { revision: sentBack.revision }),
	);
	expect(approved.review).toMatchObject({ status: "approved", decidedBy: "ed" });
	expect(approved.review).not.toHaveProperty("note");
});

interface CommentsBody {
	comments: Array<{ [key: string]: unknown; id: string }>;
}

test("keeps comments when a draft is published, until the entry is deleted", async () => {
	const { cms, createBrowser } = setup();
	const contributor = createBrowser();
	const editor = createBrowser();
	await contributor.signIn("con");
	await editor.signIn("ed");

	const read = async (response: Response) => ((await response.json()) as CommentsBody).comments;
	const url = `${entry}/comments`;
	const comment = { text: " Shorter? ", field: "title" };

	/** There is no entry yet. */
	expect((await editor.send("POST", url, comment)).status).toBe(404);

	const data = { title: "A" };
	const saved = await contributor.send("PUT", `${entry}/draft`, { data, revision: "0" });
	const { revision } = (await saved.json()) as { revision: string };

	expect((await editor.send("POST", url, { text: " " })).status).toBe(400);
	expect((await editor.send("POST", url, { text: "a".repeat(2001) })).status).toBe(400);

	const [added] = await read(await editor.send("POST", url, comment));

	/** Without email addresses. */
	expect(added).toEqual({
		id: expect.any(String) as string,
		text: "Shorter?",
		field: "title",
		author: "ed",
		at: expect.any(String) as string,
		canRemove: true,
	});

	/** Commenting does not change the draft, which can still be published with the same revision. */
	const published = await editor.send("POST", `${entry}/publish`, { revision });
	expect(published.status).toBe(200);
	expect(await read(await contributor.send("GET", url))).toMatchObject([
		{ id: added!.id, canRemove: false },
	]);
	expect(await cms.createReader().list("news")).toHaveLength(1);

	/** Contributors deal with comments, but only delete their own. */
	const commentUrl = `${url}/${added!.id}`;
	expect((await contributor.send("DELETE", commentUrl)).status).toBe(403);
	expect(await read(await contributor.send("POST", `${commentUrl}/resolve`))).toMatchObject([
		{ resolvedBy: "con", resolvedAt: expect.any(String) as string },
	]);
	const [reopened] = await read(await contributor.send("DELETE", `${commentUrl}/resolve`));
	expect(reopened).not.toHaveProperty("resolvedBy");

	const both = await read(await contributor.send("POST", url, { text: "Done." }));
	const own = both.find(({ id }) => id !== added!.id)!;
	expect(both).toHaveLength(2);
	expect(await read(await contributor.send("DELETE", `${url}/${own.id}`))).toHaveLength(1);
	expect((await contributor.send("DELETE", `${url}/${own.id}`)).status).toBe(404);

	const { revision: latest } = (await published.json()) as { revision: string };
	expect((await editor.send("DELETE", entry, { revision: latest })).status).toBe(200);
	expect(await read(await editor.send("GET", url))).toEqual([]);
});

test("discarding a draft only deletes the comments if nothing was published", async () => {
	const { cms, createBrowser } = setup();
	const { send, signIn } = createBrowser();
	await signIn("ed");
	const target = { kind: "collection", collection: "news", id: "a" } as const;
	const save = async (revision: string) => {
		const response = await send("PUT", `${entry}/draft`, { data: { title: "B" }, revision });

		return ((await response.json()) as { revision: string }).revision;
	};

	const draft = await save("0");
	await send("POST", `${entry}/comments`, { text: "One" });
	await send("DELETE", `${entry}/draft`, { revision: draft });
	expect(await cms.comments.list(target)).toEqual([]);

	await send("POST", `${entry}/publish`, { revision: await save("0") });
	const second = await save((await cms.drafts.load(target)).published.revision);
	await send("POST", `${entry}/comments`, { text: "Two" });
	await send("DELETE", `${entry}/draft`, { revision: second });
	expect(await cms.comments.list(target)).toMatchObject([{ text: "Two" }]);
});

test("publishes what the dashboard lists, without sending the data", async () => {
	const { cms, createBrowser } = setup();
	const { send, signIn } = createBrowser();
	await signIn("ed");
	await send("PUT", `${entry}/draft`, { data: { title: "A" }, revision: "0" });

	const session = {
		role: "editor",
		identity: { provider: "custom", id: "ed", login: "ed", name: "ed", email: "ed" },
	} as const;
	const page = await loadDashboard(cms, session);
	const [draft] = page.type === "ok" ? page.props.drafts : [];

	expect(draft).toMatchObject({
		target: { kind: "collection", collection: "news", id: "a" },
		label: "A",
	});

	const { revision } = draft!;

	expect((await send("POST", `${entry}/review`, { revision: "outdated" })).status).toBe(409);
	expect((await send("POST", `${entry}/publish`, { revision })).status).toBe(200);
	expect(await cms.createReader().list("news")).toMatchObject([{ id: "a", data: { title: "A" } }]);
	expect((await send("POST", `${entry}/publish`, { revision })).status).toBe(404);
});

test("signs in and out", async () => {
	const { createBrowser } = setup();
	const { cookies, send, signIn } = createBrowser();

	const response = await signIn("ed");

	expect(response.status).toBe(302);
	expect(response.headers.get("location")).toBe("/admin/media");
	expect(cookies.get("cms_session")?.options).toEqual({
		httpOnly: true,
		maxAge: 43_200,
		path: "/",
		sameSite: "lax",
		secure: true,
	});
	/** The state is only valid for one callback. */
	expect(cookies.has("cms_oauth_state")).toBe(false);

	const signedOut = await send("POST", "/api/cms/auth/logout");

	expect(signedOut.headers.get("location")).toBe("/admin/login");
	expect(cookies.size).toBe(0);
});

test("refuses to sign in with a forged state, without access, or when the provider fails", async () => {
	const { createBrowser, logs } = setup();
	const { cookies, send, signIn } = createBrowser();
	const getError = (response: Response) => response.headers.get("location");

	expect(getError(await send("GET", "/api/cms/auth/callback?code=ed&state=forged"))).toBe(
		"/admin/login?error=failed",
	);
	expect(getError(await signIn("nobody"))).toBe("/admin/login?error=forbidden");
	expect(getError(await signIn("ed", "&error=access_denied"))).toBe("/admin/login?error=denied");
	expect(getError(await signIn("broken"))).toBe("/admin/login?error=failed");
	expect(logs).toEqual([
		{ level: "error", message: "Sign-in failed.", error: new Error("broken") },
	]);
	expect(cookies.size).toBe(0);
});

test("requires a session, and the site's origin", async () => {
	const { createBrowser } = setup();
	const { send, signIn } = createBrowser();
	const draft = [`${entry}/draft`, { data: { title: "A" }, revision: "0" }] as const;

	for (const [method, path] of [
		["PUT", `${entry}/draft`],
		["POST", "/api/cms/media/uploads"],
		["GET", "/api/cms/unknown"],
	] as const) {
		// oxlint-disable-next-line no-await-in-loop
		expect((await send(method, path)).status).toBe(401);
	}

	await signIn("ed");

	const evil = { origin: "https://evil.example" };

	expect((await send("PUT", ...draft, evil)).status).toBe(403);
	expect((await send("PUT", ...draft, {})).status).toBe(403);
	expect((await send("POST", "/api/cms/auth/logout", undefined, evil)).status).toBe(403);
	expect((await send("PUT", ...draft)).status).toBe(200);
});

test("matches paths and methods", async () => {
	const { createBrowser, invalidated } = setup();
	const { send, signIn } = createBrowser();

	/** Called by other servers, so there is neither an origin, nor a session. */
	expect((await send("POST", "/api/webhooks/custom", {}, {})).status).toBe(200);
	expect(invalidated).toEqual(["webhook"]);
	expect((await send("POST", "/api/webhooks/constructor", {}, {})).status).toBe(404);

	expect((await send("GET", "/media/unknown/a.png")).status).toBe(404);
	expect((await send("GET", "/media/%/a.png")).status).toBe(404);
	expect((await send("HEAD", "/media/unknown/a.png")).status).toBe(404);

	await signIn("ed");

	const wrongMethod = await send("GET", `${entry}/draft`);

	expect(wrongMethod.status).toBe(405);
	expect(wrongMethod.headers.get("allow")).toBe("PUT, DELETE");
	expect((await send("GET", "/api/cms/unknown")).status).toBe(404);
});

test("warns when the content storage is limiting requests, with the logger of the cms", async () => {
	const { logger, logs } = createTestLogger();
	const error = new RateLimitError({ message: "Slow down.", retryAt: new Date() });
	const { createBrowser, logs: frameworkLogs } = setup({
		logger,
		storage: { ...createMemoryStorage(), resolve: () => Promise.reject(error) },
	});
	const { send, signIn } = createBrowser();

	await signIn("ed");
	const response = await send("PUT", `${entry}/draft`, { data: { title: "A" }, revision: "0" });

	expect(response.status).toBe(503);
	expect(logs).toEqual([
		{ level: "warn", message: "The content storage is limiting requests.", error },
	]);
	expect(frameworkLogs).toEqual([]);
});

test("returns whether what was published is on the site", async () => {
	const error = new Error("No permission.");
	const { cms, createBrowser, logs } = setup({
		deployments: {
			getStatus: (revision) =>
				revision === "unknown" ? Promise.reject(error) : Promise.resolve("pending"),
		},
	});
	const browser = createBrowser();
	const { send } = browser;

	expect((await send("GET", "/api/cms/deployments/a")).status).toBe(401);
	await browser.signIn("ed");

	const { published } = await cms.drafts.load({ kind: "collection", collection: "news", id: "a" });
	const response = await send("POST", `${entry}/publish`, {
		data: { title: "A" },
		revision: published.revision,
	});
	const { publishedRevision } = (await response.json()) as { publishedRevision: string };

	expect(publishedRevision).toBe((await cms.storage.resolve(cms.storage.publishedRef))!);

	const status = await send("GET", `/api/cms/deployments/${publishedRevision}`);
	expect(await status.json()).toEqual({ status: "pending" });

	/** Publishing worked, so this is not shown to the editor. */
	const unknown = await send("GET", "/api/cms/deployments/unknown");
	expect(await unknown.json()).toEqual({});
	expect(logs).toEqual([
		{ level: "warn", message: "Reading the status of a deployment failed.", error },
	]);
});

test("has no deployments without the option", async () => {
	const { send, signIn } = setup().createBrowser();
	await signIn("ed");

	expect((await send("GET", "/api/cms/deployments/a")).status).toBe(404);
});

test("returns the usages of an entry, to signed-in users only", async () => {
	const { createBrowser } = setup();
	const browser = createBrowser();

	expect((await browser.send("GET", `${entry}/usages`)).status).toBe(401);

	await browser.signIn("con");

	const response = await browser.send("GET", `${entry}/usages`);

	expect(response.status).toBe(200);
	expect(await response.json()).toEqual({ usages: [] });
	expect((await browser.send("GET", "/api/cms/collections/unknown/entries/a/usages")).status).toBe(
		404,
	);
});
