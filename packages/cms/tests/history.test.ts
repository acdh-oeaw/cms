import { afterEach, describe, expect, spyOn, test } from "bun:test";

import { createApiHandler } from "../src/api.ts";
import { createCms } from "../src/cms.ts";
import { createEntryHistoryStore } from "../src/editor/entry-history.ts";
import { createGitHubClient, createStaticTokenProvider } from "../src/github/client.ts";
import { createMediaCollection } from "../src/shared/media-collection.ts";
import { collection, defineConfig, fields, readOnly } from "../src/schema/index.ts";
import { getRestoredData } from "../src/schema/restore.ts";
import { createGitHubStorage } from "../src/storage/github/storage.ts";
import type { ContentStorage } from "../src/storage/types.ts";
import { createFakeGitHub } from "./github/fake-github.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title" }),
				legacyId: readOnly(fields.text({ label: "Legacy id" })),
			},
		}),
	},
});

const origin = "https://example.org";
const file = "content/news/a/index.json";
const url = "/api/cms/collections/news/entries/a/history";

function setup(storage: ContentStorage) {
	const cms = createCms({
		config,
		baseUrl: origin,
		storage,
		auth: {
			provider: {
				id: "custom",
				label: "Custom",
				createAuthorizationUrl: () => Promise.reject(new Error("unused")),
				handleCallback: () => Promise.reject(new Error("unused")),
			},
			authorizer: { authorize: () => Promise.resolve("contributor") },
			secret: "s".repeat(32),
		},
	});
	const handle = createApiHandler(cms);

	return async function get(path: string, isSignedIn = true): Promise<Response> {
		const values = new Map<string, string>();
		const cookies = {
			get: (name: string) => values.get(name),
			set: (name: string, value: string) => void values.set(name, value),
			delete: (name: string) => void values.delete(name),
		};

		if (isSignedIn) {
			await cms.getAuth().setSession(cookies, {
				identity: { provider: "custom", id: "1", login: "jo", name: "Jo", email: "jo@example.org" },
			});
		}

		return handle({
			request: new Request(new URL(path, origin)),
			url: new URL(path, origin),
			cookies,
			invalidate: () => Promise.resolve(),
		});
	};
}

describe("the api", () => {
	test("returns published versions, without email addresses", async () => {
		const github = createFakeGitHub({ files: { [file]: JSON.stringify({ title: "1" }) } });
		const client = createGitHubClient({
			repository: "owner/repo",
			auth: createStaticTokenProvider("t"),
			fetch: github.fetch,
		});
		const get = setup(createGitHubStorage({ client }));
		const first = github.ref("main")!;
		const deleted = github.push("main", { [file]: null });
		const last = github.push("main", { [file]: JSON.stringify({ title: "2" }) });
		const version = { author: "Someone", at: "2026-01-01T10:00:00Z" };

		expect(await (await get(url)).json()).toEqual({
			versions: [last, deleted, first].map((revision) => {
				return { ...version, revision };
			}),
			hasMore: false,
		});
		expect(await (await get(`${url}/${first}`)).json()).toEqual({ data: { title: "1" } });
		expect(await (await get(`${url}/${deleted}`)).json()).toEqual({});

		expect((await get(url, false)).status).toBe(401);
		expect((await get(`${url}?page=0`)).status).toBe(400);
		expect((await get(`${url}/main`)).status).toBe(404);
		expect((await get(`${url}/${"0".repeat(40)}`)).status).toBe(404);
		expect((await get(url.replace("/a/", "/..%2Fa/"))).status).toBe(404);
	});

	test("has no history if the storage has none", async () => {
		const get = setup(createMemoryStorage({ "content/news/a": { title: "1" } }));

		expect((await get(url)).status).toBe(404);
		expect((await get(`${url}/0`)).status).toBe(404);
	});
});

test("restoring keeps read-only fields as published", () => {
	const published = { title: "2", legacyId: "x" };

	expect(
		getRestoredData(config.collections.news, {
			version: { title: "1", legacyId: "y" },
			published,
		}),
	).toEqual({ title: "1", legacyId: "x" });
});

describe("the store", () => {
	const fetchSpy = spyOn(globalThis, "fetch");

	afterEach(() => {
		fetchSpy.mockReset();
	});

	const create = (revision: string) => {
		return { revision, author: "Jo", at: "2026-01-01T10:00:00Z" };
	};

	test("adds pages without repeating versions, and only shows the last one selected", async () => {
		const store = createEntryHistoryStore({ kind: "collection", collection: "news", id: "a" });
		const [a, b, c] = [create("a"), create("b"), create("c")];

		fetchSpy.mockResolvedValueOnce(Response.json({ versions: [a, b], hasMore: true }));
		await store.load();
		fetchSpy.mockResolvedValueOnce(Response.json({ versions: [b, c], hasMore: false }));
		await store.loadMore();
		expect(store.getState()).toMatchObject({ versions: [a, b, c], hasMore: false });

		const slow = Promise.withResolvers<Response>();
		fetchSpy.mockReturnValueOnce(slow.promise);
		const selecting = store.select(a);
		await store.select(undefined);
		slow.resolve(Response.json({ data: {} }));
		await selecting;
		expect(store.getState()).toMatchObject({ selected: undefined, isLoading: false });

		fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));
		await store.select(b);
		expect(store.getState()).toMatchObject({ error: { code: "network" }, versions: [a, b, c] });
	});
});
