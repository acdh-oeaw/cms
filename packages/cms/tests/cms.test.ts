import { expect, test } from "bun:test";

import type { APIContext } from "astro";
import { Result } from "better-result";

import { createEntryRoutes } from "../src/api.ts";
import {
	createAllowAllAuthorizer,
	createAllowlistAuthorizer,
	createCachedAuthorizer,
} from "../src/auth/authorizers.ts";
import { createDevelopmentAuthProvider } from "../src/auth/providers/development.ts";
import type { AuthProvider, Role } from "../src/auth/types.ts";
import { type CmsOptions, createCms } from "../src/cms.ts";
import type { AssetStorage } from "../src/media/assets.ts";
import { createMediaCollection } from "../src/media/collection.ts";
import { createImgproxyImageService } from "../src/media/imgproxy.ts";
import { type Config, collection, defineConfig, fields } from "../src/schema/index.ts";
import type { ContentStorage } from "../src/storage/types.ts";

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

/** Written against the public interface only, without any of the package's adapters. */
function createMemoryStorage(): ContentStorage {
	const refs = new Map([["main", "0"]]);
	const revisions = new Map<string, ReadonlyMap<string, unknown>>([["0", new Map()]]);

	return {
		name: "memory",
		resolve: (ref) => Promise.resolve(refs.get(ref)),
		read: (revision, path) => Promise.resolve(revisions.get(revision)?.get(path)),
		readFile: () => Promise.resolve(undefined),
		list(revision, path) {
			const paths = [...(revisions.get(revision)?.keys() ?? [])];

			return Promise.resolve(
				paths
					.filter((item) => item.startsWith(`${path}/`))
					.map((item) => item.slice(path.length + 1)),
			);
		},
		commit({ ref, expectedRevision, changes }) {
			const files = new Map(revisions.get(expectedRevision));

			for (const change of changes) {
				if (change.type === "put") {
					files.set(change.path, change.data);
				} else {
					files.delete(change.path);
				}
			}

			const revision = String(revisions.size);
			revisions.set(revision, files);
			refs.set(ref, revision);

			return Promise.resolve(Result.ok(revision));
		},
		listRefs: (prefix) =>
			Promise.resolve(
				[...refs]
					.filter(([ref]) => ref.startsWith(prefix))
					.map(([ref, revision]) => {
						return { ref, revision };
					}),
			),
		createRef(ref, revision) {
			refs.set(ref, revision);

			return Promise.resolve(Result.ok(undefined));
		},
		deleteRef(ref) {
			refs.delete(ref);

			return Promise.resolve();
		},
		getMergeBase: () => Promise.resolve("0"),
	};
}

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
		})
	).unwrap();
	const token = upload.url.slice("/api/cms/media/uploads/".length);

	(await media.receiveUpload({ token, content, author })).unwrap();

	const { revision } = (
		await media.complete({
			id: upload.id,
			key: upload.key,
			filename: "a.png",
			contentType: "image/png",
			author,
		})
	).unwrap();

	const entry = (await cms.createReader().entry("media", upload.id))!;

	expect(entry.data.storage).toBe("custom-assets");
	expect(cms.getImageUrl(entry.id, entry.data, { width: 320 })).toContain(
		Buffer.from(`memory://${upload.key}`).toString("base64url"),
	);

	(await media.remove({ id: upload.id, revision, author })).unwrap();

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

test("creates auth on first use, and refuses development auth outside of astro dev", () => {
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
		expect(() => setup({ auth }).getAuth()).toThrow("only available in `astro dev`");
	}
});

test("the api lets contributors save drafts, but only editors publish and delete", async () => {
	const cms = setup();
	const routes = createEntryRoutes(cms, () => {
		return { kind: "collection", collection: "news", id: "a" };
	});

	const invalidated: Array<string> = [];

	function call(route: keyof typeof routes, role: Role, body: unknown): Promise<Response> {
		const context = {
			request: new Request("https://example.org", { method: "POST", body: JSON.stringify(body) }),
			params: {},
			locals: {
				session: { role, identity: { provider: "custom", id: "1", login: "a", ...author } },
			},
			cache: {
				enabled: true,
				invalidate({ tags }: { tags: Array<string> }) {
					invalidated.push(...tags);

					return Promise.resolve();
				},
			},
		} as unknown as APIContext;

		return Promise.resolve(routes[route](context)) as Promise<Response>;
	}

	const data = { title: "A" };
	const saved = await call("saveDraft", "contributor", { data, revision: "0" });
	const { revision } = (await saved.json()) as { revision: string };

	expect(saved.status).toBe(200);
	expect((await call("publish", "contributor", { data, revision })).status).toBe(403);
	expect((await call("remove", "contributor", { revision })).status).toBe(403);
	expect(await cms.createReader().list("news")).toEqual([]);
	expect(invalidated).toEqual([]);

	expect((await call("publish", "editor", { data, revision })).status).toBe(200);
	expect(await cms.createReader().list("news")).toEqual([{ collection: "news", id: "a", data }]);
	expect(invalidated).toEqual(["cms:collection:news", "cms:entry:news:a"]);
});

test("imgproxy urls must be signed, unless explicitly allowed", () => {
	const baseUrl = "https://imgproxy.example.org";

	expect(() => createImgproxyImageService({ baseUrl })).toThrow("allowUnsigned");
	expect(() => createImgproxyImageService({ baseUrl, key: "aa", allowUnsigned: true })).toThrow(
		"both",
	);
	expect(() => createImgproxyImageService({ baseUrl, key: "aa", salt: "bb" })).not.toThrow();
});
