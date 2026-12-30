import { afterAll, beforeAll, expect, test } from "bun:test";

import { createApiHandler } from "../../src/api.ts";
import { createCms } from "../../src/cms.ts";
import type { AssetStorage } from "../../src/media/assets.ts";
import { createS3AssetStorage } from "../../src/media/s3.ts";
import { defineConfig } from "../../src/schema/index.ts";
import { createMediaCollection } from "../../src/shared/media-collection.ts";
import { createMemoryStorage } from "../memory-storage.ts";

const origin = "https://example.org";
const content = "0123456789";

/** Only what is needed to read a file. */
let server: ReturnType<typeof Bun.serve>;

beforeAll(() => {
	server = Bun.serve({
		port: 0,
		fetch(request) {
			const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");

			if (range == null) {
				return new Response(content);
			}

			const start = Number(range[1]);
			const end = range[2] !== "" ? Number(range[2]) : content.length - 1;

			return new Response(content.slice(start, end + 1), {
				status: 206,
				headers: { "content-range": `bytes ${String(start)}-${String(end)}/10` },
			});
		},
	});
});

afterAll(() => server.stop(true));

function createMemoryAssets(): AssetStorage {
	return {
		name: "s3",
		createKey: (id, filename) => `media/${id}/${filename}`,
		createUploadUrl: () => Promise.resolve(undefined),
		put: () => Promise.resolve(),
		stat: () => Promise.resolve({ size: content.length }),
		get: () => Promise.resolve(new Blob([content])),
		delete: () => Promise.resolve(),
		getSourceUrl: (_key, publicUrl) => publicUrl,
	};
}

function createS3Assets(): AssetStorage {
	return createS3AssetStorage({
		client: new Bun.S3Client({
			endpoint: `http://localhost:${String(server.port)}`,
			bucket: "media",
			accessKeyId: "a",
			secretAccessKey: "b",
		}),
		bucket: "media",
	});
}

async function request(
	assets: AssetStorage,
	options: { contentType?: string; headers?: Record<string, string>; method?: string } = {},
): Promise<Response> {
	const { contentType = "application/pdf", headers, method = "GET" } = options;
	const storage = createMemoryStorage();

	await storage.commit({
		ref: storage.publishedRef,
		expectedRevision: (await storage.resolve(storage.publishedRef))!,
		changes: [
			{
				type: "put",
				path: "content/media/a",
				data: {
					alt: "",
					filename: "a.bin",
					contentType,
					size: content.length,
					storage: "s3",
					key: "media/a/a.bin",
				},
			},
		],
		message: "",
		author: { name: "", email: "" },
	});

	const cms = createCms({
		config: defineConfig({ collections: { media: createMediaCollection() } }),
		baseUrl: origin,
		storage,
		assets: { storages: [assets], uploadTo: "s3" },
		/** Files are public. */
		auth: () => {
			throw new Error("unused");
		},
	});
	const url = new URL("/media/a/a.bin", origin);

	return createApiHandler(cms)({
		request: new Request(url, { method, headers }),
		url,
		cookies: { get: () => undefined, set() {}, delete() {} },
		invalidate: () => Promise.resolve(),
	});
}

const storages = [
	["a blob", createMemoryAssets],
	["s3", createS3Assets],
] as const;

test.each(storages)("serves files from %s", async (_name, createAssets) => {
	const response = await request(createAssets());

	expect(response.status).toBe(200);
	expect(response.headers.get("content-type")).toBe("application/pdf");
	expect(await response.text()).toBe(content);
});
