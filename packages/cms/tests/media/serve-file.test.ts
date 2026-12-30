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

test.each(storages)("serves parts of files from %s", async (_name, createAssets) => {
	for (const [range, body, contentRange] of [
		["bytes=0-1", "01", "bytes 0-1/10"],
		["bytes=4-", "456789", "bytes 4-9/10"],
		["bytes=8-100", "89", "bytes 8-9/10"],
		["bytes=-3", "789", "bytes 7-9/10"],
	] as const) {
		// oxlint-disable-next-line no-await-in-loop
		const response = await request(createAssets(), {
			contentType: "audio/wav",
			headers: { range },
		});

		expect(response.status).toBe(206);
		expect(response.headers.get("content-range")).toBe(contentRange);
		expect(response.headers.get("content-length")).toBe(String(body.length));
		// oxlint-disable-next-line no-await-in-loop
		expect(await response.text()).toBe(body);
	}
});

test("rejects ranges after the end of the file, and ignores what it does not support", async () => {
	const assets = createMemoryAssets();
	const unsatisfiable = await request(assets, { headers: { range: "bytes=10-" } });

	expect(unsatisfiable.status).toBe(416);
	expect(unsatisfiable.headers.get("content-range")).toBe("bytes */10");

	const ignored: Array<Parameters<typeof request>[1]> = [
		{ headers: { range: "bytes=0-1,3-4" } },
		{ headers: { range: "bytes=5-2" } },
		{ headers: { range: "bytes=-" } },
		{ headers: { range: "bytes=0-1", "if-range": '"etag"' } },
		{ headers: { range: "bytes=0-1" }, method: "HEAD" },
	];

	for (const options of ignored) {
		// oxlint-disable-next-line no-await-in-loop
		const response = await request(assets, options);

		expect(response.status).toBe(200);
		expect(response.headers.get("accept-ranges")).toBe("bytes");
	}
});

test("only serves files inline which browsers show, or play", async () => {
	for (const [contentType, disposition] of [
		["audio/wav", null],
		["video/mp4", null],
		["application/pdf", null],
		["application/zip", "attachment"],
	] as const) {
		// oxlint-disable-next-line no-await-in-loop
		const response = await request(createMemoryAssets(), { contentType });

		expect(response.headers.get("content-disposition")).toBe(disposition);
	}
});
