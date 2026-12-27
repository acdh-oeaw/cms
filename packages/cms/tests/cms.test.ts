import { expect, test } from "bun:test";

import {
	createAllowAllAuthorizer,
	createAllowlistAuthorizer,
	createCachedAuthorizer,
} from "../src/auth/authorizers.ts";
import { createDevelopmentAuthProvider } from "../src/auth/providers/development.ts";
import type { AuthProvider } from "../src/auth/types.ts";
import { type CmsOptions, createCms } from "../src/cms.ts";
import type { AssetStorage } from "../src/media/assets.ts";
import { createMediaCollection } from "../src/media/collection.ts";
import { createImgproxyImageService } from "../src/media/imgproxy.ts";
import { type Config, collection, defineConfig, fields } from "../src/schema/index.ts";
import type { Reader } from "../src/reader.ts";
import { createMemorySearchBackend } from "../src/search/memory.ts";
import { createTestLogger, getRejection } from "./helpers.ts";
import { createMemoryStorage } from "./memory-storage.ts";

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

const secret = "s".repeat(32);
const author = { name: "A", email: "a@example.org" };
const actor = { role: "editor", identity: author } as const;

function createMemoryAssets(name: string): AssetStorage & { files: Map<string, Uint8Array> } {
	const files = new Map<string, Uint8Array>();

	return {
		name,
		files,
		createKey: (id, filename) => `${id}/${filename}`,
		createUploadUrl: () => Promise.resolve(undefined),
		put({ key, content }) {
			files.set(key, content);

			return Promise.resolve();
		},
		stat(key) {
			const file = files.get(key);

			return Promise.resolve(file != null ? { size: file.byteLength } : undefined);
		},
		get: () => Promise.resolve(undefined),
		delete(key) {
			files.delete(key);

			return Promise.resolve();
		},
		getSourceUrl: (key) => `memory://${key}`,
	};
}

const provider: AuthProvider = {
	id: "custom",
	label: "Custom",
	createAuthorizationUrl: ({ redirectUri }) => Promise.resolve(new URL(redirectUri)),
	handleCallback: () => Promise.resolve({ provider: "custom", id: "1", login: "a", ...author }),
};

function setup(options: Partial<CmsOptions<typeof config>> = {}) {
	return createCms({
		config,
		baseUrl: "https://example.org",
		storage: createMemoryStorage(),
		auth: { provider, authorizer: createAllowlistAuthorizer({ editors: ["a"] }), secret },
		...options,
	});
}

test("works with custom implementations of every layer", async () => {
	const assets = createMemoryAssets("custom-assets");
	const cms = setup({
		assets: { storages: [createMemoryAssets("previous"), assets], uploadTo: "custom-assets" },
		images: createImgproxyImageService({
			baseUrl: "https://imgproxy.example.org",
			allowUnsigned: true,
		}),
	});
	const media = cms.getMedia();
	const content = new Uint8Array([1, 2, 3]);
	const upload = (
		await media.createUpload({
			filename: "a.png",
			contentType: "image/png",
			size: content.byteLength,
			actor,
		})
	).unwrap();
	const token = upload.url.slice("/api/cms/media/uploads/".length);

	(await media.receiveUpload({ token, content, actor })).unwrap();

	const { revision } = (
		await media.complete({
			id: upload.id,
			key: upload.key,
			filename: "a.png",
			contentType: "image/png",
			actor,
		})
	).unwrap();

	const entry = (await cms.createReader().entry("media", upload.id))!;

	expect(entry.data.storage).toBe("custom-assets");
	expect(cms.getImageUrl(entry.id, entry.data, { width: 320 })).toContain(
		Buffer.from(`memory://${upload.key}`).toString("base64url"),
	);

	(await media.remove({ id: upload.id, revision, actor })).unwrap();

	expect(assets.files.size).toBe(0);
	expect(await cms.createReader().list("media")).toEqual([]);
});

test("rejects misconfigured asset storages, and a missing media collection", () => {
	const assets = createMemoryAssets("a");

	expect(() => setup({ assets: { storages: [assets], uploadTo: "b" } })).toThrow('none named "b"');
	expect(() => setup({ assets: { storages: [assets, assets] } })).toThrow("unique");
	expect(() => setup({ assets: { storages: [] } })).toThrow("Uploads need");

	const withoutMedia: Config = defineConfig({ collections: { news: config.collections.news } });

	expect(() =>
		createCms({
			config: withoutMedia,
			baseUrl: "https://example.org",
			storage: createMemoryStorage(),
			auth: { provider, authorizer: createAllowAllAuthorizer(), secret },
		}),
	).toThrow('"media" collection');
});

test("creates auth on first use, and refuses development auth outside of development", () => {
	const authorizer = createAllowlistAuthorizer({ editors: ["a"] });
	const broken = setup({
		auth() {
			throw new Error("misconfigured");
		},
	});

	expect(() => broken.createReader()).not.toThrow();
	expect(() => broken.getAuth()).toThrow("misconfigured");

	for (const auth of [
		{ provider: createDevelopmentAuthProvider(), authorizer, secret },
		{ provider, authorizer: createAllowAllAuthorizer(), secret },
		{
			provider,
			authorizer: createCachedAuthorizer(createAllowAllAuthorizer(), { ttl: 1 }),
			secret,
		},
	]) {
		expect(() => setup({ auth }).getAuth()).toThrow("only available in development");
	}
});

test("imgproxy urls must be signed, unless explicitly allowed", () => {
	const baseUrl = "https://imgproxy.example.org";

	expect(() => createImgproxyImageService({ baseUrl })).toThrow("allowUnsigned");
	expect(() => createImgproxyImageService({ baseUrl, key: "aa", allowUnsigned: true })).toThrow(
		"both",
	);
	expect(() => createImgproxyImageService({ baseUrl, key: "aa", salt: "bb" })).not.toThrow();
});

const searchOptions = {
	async loadDocuments(reader: Reader<typeof config>) {
		const news = await reader.list("news");

		return news.map(({ id, data }) => {
			return { id, type: "news", title: data.title, text: "", url: `/news/${id}` };
		});
	},
};

const searchQuery = { query: "title", page: 1, perPage: 10 };

function createNewsStorage() {
	const storage = createMemoryStorage({ "content/news/a": { title: "First title" } });

	async function publish(title: string): Promise<void> {
		const result = await storage.commit({
			ref: "main",
			expectedRevision: (await storage.resolve("main"))!,
			changes: [{ type: "put", path: "content/news/a", data: { title } }],
			message: "",
			author,
		});

		result.unwrap();
	}

	return { storage, publish };
}

test("searches published content, also after it has changed", async () => {
	const { storage, publish } = createNewsStorage();
	const cms = setup({
		storage,
		search: { ...searchOptions, backend: createMemorySearchBackend() },
	});
	const getTitles = async () =>
		(await cms.search(searchQuery)).hits.map((hit) => hit.document.title);

	expect(await getTitles()).toEqual(["First title"]);

	await publish("Second title");
	expect(await getTitles()).toEqual(["Second title"]);
});

test("builds the search index from the revision it is labelled with", async () => {
	const { storage, publish } = createNewsStorage();
	const backend = createMemorySearchBackend();
	const revision = await storage.resolve("main");
	let isPublished = false;
	const cms = setup({
		storage,
		search: {
			backend,
			async loadDocuments(reader) {
				/** Someone publishes after the revision was determined, but before content is read. */
				if (!isPublished) {
					isPublished = true;
					await publish("Second title");
				}

				return searchOptions.loadDocuments(reader);
			},
		},
	});

	const { hits } = await cms.search(searchQuery);

	expect(await backend.getRevision()).toBe(revision);
	expect(hits.map((hit) => hit.document.title)).toEqual(["First title"]);

	const next = await cms.search(searchQuery);

	expect(next.hits.map((hit) => hit.document.title)).toEqual(["Second title"]);
});

test("logs failed rebuilds of the search index, and uses the previous one", async () => {
	const { logger, logs } = createTestLogger();
	const { storage, publish } = createNewsStorage();
	const error = new Error("broken");
	let isBroken = false;
	const cms = setup({
		storage,
		logger,
		search: {
			backend: createMemorySearchBackend(),
			loadDocuments: (reader) =>
				isBroken ? Promise.reject(error) : searchOptions.loadDocuments(reader),
		},
	});

	await cms.search(searchQuery);
	isBroken = true;
	await publish("Second title");

	expect((await cms.search(searchQuery)).total).toBe(1);
	expect(logs).toEqual([{ level: "error", message: "Rebuilding the search index failed.", error }]);
});

test("fails to search without a search option", async () => {
	expect(await getRejection(setup().search(searchQuery))).toMatchObject({
		message: "Search is not configured, pass a `search` option to `createCms()`.",
	});
});
