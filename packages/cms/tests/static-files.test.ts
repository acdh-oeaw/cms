import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";

import sharp from "sharp";

import { writeStaticFiles } from "../src/astro/static-media.ts";
import { createAllowAllAuthorizer } from "../src/auth/authorizers.ts";
import { createDevelopmentAuthProvider } from "../src/auth/providers/development.ts";
import { type CmsOptions, createCms } from "../src/cms.ts";
import type { AssetStorage } from "../src/media/assets.ts";
import { createImgproxyImageService } from "../src/media/imgproxy.ts";
import { collection, defineConfig, fields } from "../src/schema/index.ts";
import { createMediaCollection } from "../src/shared/media-collection.ts";
import { type StaticFiles, collectStaticFiles, getStaticPath } from "../src/static-files.ts";
import { getRejection } from "./helpers.ts";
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

const photo = {
	alt: "",
	filename: "Photo.jpg",
	contentType: "image/jpeg",
	size: 1,
	width: 800,
	height: 400,
	storage: "files",
	key: "photo-1/photo.jpg",
} as const;

const table = {
	alt: "",
	filename: "Table.csv",
	contentType: "text/csv",
	size: 3,
	storage: "files",
	key: "table-1/table.csv",
} as const;

const contents = new Map<string, Uint8Array<ArrayBuffer>>([
	[table.key, new TextEncoder().encode("a,b")],
	[
		photo.key,
		new Uint8Array(
			await sharp({ create: { width: 800, height: 400, channels: 3, background: "red" } })
				.jpeg()
				.toBuffer(),
		),
	],
]);

function createAssets(getSourceUrl: AssetStorage["getSourceUrl"]): AssetStorage {
	return {
		name: "files",
		createKey: (id, filename) => `${id}/${filename}`,
		createUploadUrl: () => Promise.resolve(undefined),
		put: () => Promise.resolve(),
		stat: () => Promise.resolve(undefined),
		get(key) {
			const content = contents.get(key);

			return Promise.resolve(content != null ? new Blob([content]) : undefined);
		},
		delete: () => Promise.resolve(),
		getSourceUrl,
	};
}

function setup(options: Partial<CmsOptions<typeof config>> = {}) {
	return createCms({
		config,
		baseUrl: "https://example.org",
		storage: createMemoryStorage({
			"content/media/photo-1": photo,
			"content/media/table-1": table,
		}),
		assets: { storages: [createAssets((_key, publicUrl) => publicUrl)] },
		auth: {
			provider: createDevelopmentAuthProvider(),
			authorizer: createAllowAllAuthorizer(),
			secret: "s".repeat(32),
		},
		...options,
	});
}

const imgproxy = createImgproxyImageService({
	baseUrl: "https://images.example.org",
	allowUnsigned: true,
});

let directory: string;
let files: StaticFiles;

beforeEach(async () => {
	directory = await mkdtemp(path.join(tmpdir(), "cms-static-"));
	files = collectStaticFiles(true);
});

afterEach(async () => {
	collectStaticFiles(false);
	await rm(directory, { force: true, recursive: true });
});

test("keeps the path of originals, and adds a directory for variants", () => {
	expect(getStaticPath("/media/a/photo.jpg")).toBe("/media/a/photo.jpg");
	expect(getStaticPath("/media/a/photo.jpg?w=960&f=webp")).toBe("/media/a/w-960/photo.webp");
	expect(getStaticPath("/media/a/photo.jpg?w=320&h=640&fit=fill&f=avif&q=80")).toBe(
		"/media/a/w-320-h-640-fit-fill-q-80/photo.avif",
	);
});

test("does not change urls unless files are collected", () => {
	collectStaticFiles(false);

	expect(setup().getImageUrl("photo-1", photo, { width: 320 })).toBe(
		"/media/photo-1/photo.jpg?w=320&f=webp",
	);
});

test.each([
	{ width: 200, srcset: "w-320/photo.webp 200w" },
	{ width: 320, srcset: "w-320/photo.webp 320w" },
	{ width: 600, srcset: "w-320/photo.webp 320w, w-640/photo.webp 600w" },
	{ width: 960, srcset: "w-320/photo.webp 320w, w-640/photo.webp 640w, w-960/photo.webp 960w" },
	{ width: 2000, srcset: "w-320/photo.webp 320w, w-640/photo.webp 640w, w-960/photo.webp 960w" },
	{
		width: undefined,
		srcset: "w-320/photo.webp 320w, w-640/photo.webp 640w, w-960/photo.webp 960w",
	},
])("includes the full size of images in the srcset: $width", ({ width, srcset }) => {
	expect(
		setup()
			.getImageSrcSet("photo-1", { ...photo, width }, [320, 640, 960])
			?.replaceAll("/media/photo-1/", ""),
	).toBe(srcset);
});

test("writes exactly the files which were used", async () => {
	const cms = setup();

	expect(cms.getImageUrl("photo-1", photo, { width: 640 })).toBe("/media/photo-1/w-640/photo.webp");
	expect(cms.getImageSrcSet("photo-1", photo, [320, 640, 960])).toBe(
		"/media/photo-1/w-320/photo.webp 320w, /media/photo-1/w-640/photo.webp 640w, /media/photo-1/w-960/photo.webp 800w",
	);
	expect(cms.getMediaUrl("table-1", table)).toBe("/media/table-1/table.csv");

	await writeStaticFiles(files, directory);

	const written = await readdir(directory, { recursive: true, withFileTypes: true });

	expect(
		written
			.filter((file) => file.isFile())
			.map((file) => path.relative(directory, path.join(file.parentPath, file.name)))
			.toSorted(),
	).toEqual([
		"media/photo-1/w-320/photo.webp",
		"media/photo-1/w-640/photo.webp",
		"media/photo-1/w-960/photo.webp",
		"media/table-1/table.csv",
	]);
	expect(await readFile(path.join(directory, "media/table-1/table.csv"), "utf-8")).toBe("a,b");
	expect(
		await sharp(path.join(directory, "media/photo-1/w-320/photo.webp")).metadata(),
	).toMatchObject({ format: "webp", width: 320, height: 160 });
	/** Not enlarged, as the `srcset` says. */
	expect(
		await sharp(path.join(directory, "media/photo-1/w-960/photo.webp")).metadata(),
	).toMatchObject({ width: 800, height: 400 });
});

test("collects files which rich text links to", async () => {
	const link = { type: "link", attrs: { href: "entry:media/table-1" } };

	await setup()
		.createReader()
		.resolveLinks({
			type: "doc",
			content: [
				{ type: "paragraph", content: [{ type: "text", text: "Table", marks: [{ ...link }] }] },
			],
		});

	expect([...files.keys()]).toEqual(["/media/table-1/table.csv"]);
});

test("only collects originals for imgproxy if it reads them from the site", () => {
	const url = setup({ images: imgproxy }).getImageUrl("photo-1", photo, { width: 320 });

	expect(url).toStartWith("https://images.example.org/");
	expect([...files.keys()]).toEqual(["/media/photo-1/photo.jpg"]);

	files = collectStaticFiles(true);

	setup({
		images: imgproxy,
		assets: { storages: [createAssets((key) => `s3://bucket/${key}`)] },
	}).getImageUrl("photo-1", photo, { width: 320 });

	expect([...files.keys()]).toEqual([]);
});

test("fails if a file is missing", async () => {
	setup().getMediaUrl("gone-1", { key: "gone-1/gone.pdf" });

	expect(await getRejection(writeStaticFiles(files, directory))).toMatchObject({
		message: expect.stringContaining("/media/gone-1/gone.pdf"),
	});
});
