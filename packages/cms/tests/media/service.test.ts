import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";

import { createSealedCodec } from "../../src/auth/sealed.ts";
import { createDrafts } from "../../src/drafts.ts";
import type { AssetStorage } from "../../src/media/assets.ts";
import { createS3AssetStorage } from "../../src/media/s3.ts";
import { createRepositoryAssetStorage } from "../../src/media/repository.ts";
import { getUploadContentType } from "../../src/shared/content-types.ts";
import { createMediaCollection } from "../../src/shared/media-collection.ts";
import {
	MediaInUseError,
	MediaUploadError,
	UploadTokenSchema,
	createMediaService,
} from "../../src/media/service.ts";
import { block, collection, defineConfig, fields, optional } from "../../src/schema/index.ts";
import { createGitHubClient, createStaticTokenProvider } from "../../src/github/client.ts";
import { createGitHubStorage } from "../../src/storage/github/storage.ts";
import { createFakeGitHub } from "../github/fake-github.ts";

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title" }),
				image: optional(fields.image({ label: "Image" })),
				content: fields.richText({
					label: "Content",
					blocks: {
						figure: block({ label: "Figure", fields: { image: fields.image({ label: "Image" }) } }),
					},
				}),
			},
		}),
	},
});

const author = { name: "Jane Doe", email: "jane@example.org" };
const actor = { role: "editor", identity: author } as const;
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function setup(direct?: AssetStorage) {
	const github = createFakeGitHub({ files: {} });
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("t"),
		fetch: github.fetch,
	});
	const storage = createGitHubStorage({ client, refTtl: 0 });
	const drafts = createDrafts({ config, storage });
	const media = createMediaService({
		config,
		storage,
		drafts,
		collection: "media",
		assets: {
			repo: createRepositoryAssetStorage({
				storage,
				path: "content/media",
				commitMessage: config.commitMessage,
			}),
			...(direct != null ? { [direct.name]: direct } : {}),
		},
		uploadTo: direct?.name ?? "repo",
		uploadTokens: createSealedCodec({
			secret: "s".repeat(32),
			purpose: "upload",
			schema: UploadTokenSchema,
		}),
		maxSize: 1024,
	});

	return { github, storage, drafts, media };
}

function getFilename(filename: string): string {
	return filename.toLowerCase().replaceAll(" ", "-");
}

async function upload(media: ReturnType<typeof setup>["media"], filename = "Team Photo 2026.PNG") {
	const created = (
		await media.createUpload({ filename, contentType: "image/png", size: png.byteLength, actor })
	).unwrap();
	const { token } = created;

	(await media.receiveUpload({ token, content: png, actor })).unwrap();

	const completed = await media.complete({
		token,
		width: 800.4,
		height: 600,
		actor,
	});

	const key = `content/media/${created.id}/${getFilename(filename)}`;

	return { created, completed, key };
}

describe("media", () => {
	test("uploads through the server into the repository, next to the media entry", async () => {
		const { github, media } = setup();

		const { created, completed, key } = await upload(media);

		expect(created.id).toMatch(/^team-photo-2026-[a-z0-9]{6}$/);
		expect(created.url).toStartWith("/api/cms/media/uploads/");
		expect(completed.isOk()).toBe(true);
		expect(github.file("main", key)).toBe(Buffer.from(png).toString("binary"));
		expect(JSON.parse(github.file("main", `content/media/${created.id}/index.json`)!)).toEqual({
			alt: "",
			filename: "Team Photo 2026.PNG",
			contentType: "image/png",
			size: 8,
			width: 800,
			height: 600,
			storage: "repo",
			key: `content/media/${created.id}/team-photo-2026.png`,
		});
	});

	describe("files which are uploaded again", () => {
		const hash = createHash("sha256").update(png).digest("hex");
		const file = { filename: "b.png", contentType: "image/png", size: png.byteLength, actor };

		async function uploadWithHash(media: ReturnType<typeof setup>["media"]) {
			const { token } = (await media.createUpload({ ...file, hash })).unwrap();
			(await media.receiveUpload({ token, content: png, actor })).unwrap();

			return (await media.complete({ token, actor })).unwrap();
		}

		test("are refused, unless allowed", async () => {
			const { github, media } = setup();
			const { id } = await uploadWithHash(media);

			expect(JSON.parse(github.file("main", `content/media/${id}/index.json`)!)).toMatchObject({
				hash,
			});

			const again = await media.createUpload({ ...file, hash });
			expect(again.isErr() && again.error).toMatchObject({ _tag: "MediaFileExistsError", id });
			expect((await media.createUpload({ ...file, hash, allowDuplicate: true })).isOk()).toBe(true);
		});

		test("are found without a hash in the entry, by reading files of the same size", async () => {
			const { media } = setup();
			const { created } = await upload(media);

			const again = await media.createUpload({ ...file, hash });
			expect(again.isErr() && again.error).toMatchObject({ id: created.id });

			const sameSize = createHash("sha256").update(new Uint8Array(8)).digest("hex");
			expect((await media.createUpload({ ...file, hash: sameSize })).isOk()).toBe(true);
		});

		test("are not found once the entry is deleted", async () => {
			const { storage, media } = setup();
			const { id } = await uploadWithHash(media);

			(await media.remove({ id, revision: (await storage.resolve("main"))!, actor })).unwrap();

			expect((await media.createUpload({ ...file, hash })).isOk()).toBe(true);
		});

		test("have to be the announced ones, also when uploaded to the storage directly", async () => {
			const bucket = new Map<string, Uint8Array<ArrayBuffer>>();
			const { github, media } = setup(
				createS3AssetStorage({
					bucket: "bucket",
					client: {
						presign: (key) => `https://s3.example.org/${key}`,
						write: () => Promise.reject(new Error("Not uploaded through the server.")),
						exists: (key) => Promise.resolve(bucket.has(key)),
						stat: (key) => Promise.resolve({ size: bucket.get(key)!.byteLength }),
						file: (key) =>
							Object.assign(new Blob([bucket.get(key)!]), {
								exists: () => Promise.resolve(bucket.has(key)),
							}),
						delete(key) {
							bucket.delete(key);

							return Promise.resolve();
						},
					},
				}),
			);

			const wrong = (await media.createUpload({ ...file, hash })).unwrap();
			const wrongKey = new URL(wrong.url).pathname.slice(1);
			bucket.set(wrongKey, new Uint8Array(png.byteLength));
			const refused = await media.complete({ token: wrong.token, actor });
			expect(refused.isErr() && refused.error).toMatchObject({ code: "upload-failed" });
			expect(bucket.size).toBe(0);
			expect(github.file("main", `content/media/${wrong.id}/index.json`)).toBeUndefined();

			const { id, token, url } = (await media.createUpload({ ...file, hash })).unwrap();
			bucket.set(new URL(url).pathname.slice(1), png);
			(await media.complete({ token, actor })).unwrap();
			expect(JSON.parse(github.file("main", `content/media/${id}/index.json`)!)).toMatchObject({
				hash,
			});
		});

		test("have to be the announced ones", async () => {
			const { media } = setup();
			const { token } = (await media.createUpload({ ...file, hash })).unwrap();
			const result = await media.receiveUpload({ token, content: new Uint8Array(8), actor });

			expect(result.isErr()).toBe(true);
		});
	});

	test("keeps the extension of documents", async () => {
		const { github, media } = setup();
		const contentType = getUploadContentType({ name: "Data analysis.Rmd", type: "" })!;
		const { id, token } = (
			await media.createUpload({ filename: "Data analysis.Rmd", contentType, size: 8, actor })
		).unwrap();

		(await media.receiveUpload({ token, content: png, actor })).unwrap();

		expect(github.file("main", `content/media/${id}/data-analysis.rmd`)).toBeDefined();
	});

	test("rejects unsupported types, and files which are too large", async () => {
		const { media } = setup();

		const type = await media.createUpload({
			filename: "a.exe",
			contentType: "application/x-msdownload",
			size: 1,
			actor,
		});
		const size = await media.createUpload({
			filename: "a.png",
			contentType: "image/png",
			size: 1025,
			actor,
		});

		expect(type.isErr() && MediaUploadError.is(type.error)).toBe(true);
		expect(size.isErr() && MediaUploadError.is(size.error)).toBe(true);
	});

	test("only accepts the announced file, from who announced it", async () => {
		const { media } = setup();
		const { token } = (
			await media.createUpload({ filename: "a.png", contentType: "image/png", size: 8, actor })
		).unwrap();
		const someoneElse = { role: "editor", identity: { name: "B", email: "b@b" } } as const;

		const results = [
			await media.receiveUpload({ token, content: new Uint8Array(9), actor }),
			await media.receiveUpload({ token: "forged", content: png, actor }),
			await media.receiveUpload({ token, content: png, actor: someoneElse }),
			/** Not uploaded yet. */
			await media.complete({ token, actor }),
			await media.complete({ token: "forged", actor }),
		];

		for (const result of results) {
			expect(result.isErr() && MediaUploadError.is(result.error)).toBe(true);
		}
	});

	test("never replaces, or deletes, the file of an entry with its upload token", async () => {
		const { github, media } = setup();
		const { created, key } = await upload(media);
		const { token } = created;
		const before = github.file("main", key);

		const replaced = await media.receiveUpload({ token, content: new Uint8Array(8), actor });
		const completed = await media.complete({ token, actor });

		expect(replaced.isErr()).toBe(true);
		expect(completed.isErr() && completed.error._tag).toBe("EntryExistsError");
		expect(github.file("main", key)).toBe(before);
	});

	test("finds usages in fields, rich text blocks, and drafts - and refuses to delete used media", async () => {
		const { storage, drafts, media } = setup();
		const { created } = await upload(media);
		const id = created.id;
		const revision = (await storage.resolve("main"))!;

		await drafts.publish({
			target: { kind: "collection", collection: "news", id: "a" },
			data: { title: "A", image: id, content: { type: "doc", content: [] } },
			revision,
			actor,
		});
		await drafts.save({
			target: { kind: "collection", collection: "news", id: "b" },
			data: {
				title: "B",
				content: { type: "doc", content: [{ type: "figure", attrs: { image: id } }] },
			},
			revision: (await storage.resolve("main"))!,
			actor,
		});

		expect(await media.findUsages(id)).toEqual([
			{
				target: { kind: "collection", collection: "news", id: "a" },
				path: "image",
				isDraft: false,
			},
			{
				target: { kind: "collection", collection: "news", id: "b" },
				path: "content<figure>[0].image",
				isDraft: true,
			},
		]);

		const removed = await media.remove({ id, revision: (await storage.resolve("main"))!, actor });
		expect(removed.isErr() && MediaInUseError.is(removed.error)).toBe(true);
	});

	test("does not delete media which was just used in a draft by another process", async () => {
		const { github, storage, drafts, media } = setup();
		const { created } = await upload(media);
		const target = { kind: "collection", collection: "news", id: "a" } as const;
		const data = { title: "A", content: { type: "doc", content: [] } };
		const revision = (await storage.resolve("main"))!;
		const saved = (await drafts.save({ target, data, revision, actor })).unwrap();

		const other = createDrafts({
			config,
			storage: createGitHubStorage({
				client: createGitHubClient({
					repository: "owner/repo",
					auth: createStaticTokenProvider("t"),
					fetch: github.fetch,
				}),
			}),
		});
		(
			await other.save({
				target,
				data: { ...data, image: created.id },
				revision: saved.revision,
				actor,
			})
		).unwrap();

		const removed = await media.remove({ id: created.id, revision, actor });
		expect(removed.isErr() && MediaInUseError.is(removed.error)).toBe(true);
	});

	test("deletes unused media, together with the file", async () => {
		const { github, storage, media } = setup();
		const { created, key } = await upload(media);

		const removed = await media.remove({
			id: created.id,
			revision: (await storage.resolve("main"))!,
			actor,
		});

		expect(removed.isOk()).toBe(true);
		expect(github.file("main", key)).toBeUndefined();
		expect(github.file("main", `content/media/${created.id}/index.json`)).toBeUndefined();
	});
});
