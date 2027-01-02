import { describe, expect, test } from "bun:test";

import { createGitHubClient, createStaticTokenProvider } from "../../src/github/client.ts";
import { createGitHubStorage } from "../../src/storage/github/storage.ts";
import { ConflictError, RefNotFoundError, RevisionNotFoundError } from "../../src/storage/types.ts";
import { createFakeGitHub } from "./fake-github.ts";
import { getRejection } from "../helpers.ts";

const author = { name: "Jane Doe", email: "jane@example.org" };

const committer = { name: "CMS", email: "cms@example.org" };

function setup(params?: { now?: () => number }) {
	const github = createFakeGitHub({
		files: {
			"content/news/a/index.json": JSON.stringify({ title: "A" }),
			"content/news/a/image.jpg": "binary",
			"content/news/b/index.json": JSON.stringify({ title: "B" }),
			"content/news/readme.md": "not an entry",
			"src/pages/index.astro": "code",
		},
	});
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("token"),
		fetch: github.fetch,
	});
	const storage = createGitHubStorage({ client, committer, now: params?.now });

	return { github, storage };
}

function count(requests: Array<string>, prefix: string): number {
	return requests.filter((request) => request.startsWith(prefix)).length;
}

describe("github storage", () => {
	test("lists the versions of an entry, in pages", async () => {
		const { github, storage } = setup();
		const path = "content/news/a";
		const first = github.ref("main")!;
		const file = `${path}/index.json`;
		const revisions = Array.from({ length: 20 }, (_, index) =>
			github.push("main", { [file]: JSON.stringify({ title: String(index) }) }),
		);
		/** Neither other entries, nor other files. */
		const revision = github.push("main", { "content/news/b/index.json": "{}", [`${path}/x`]: "" });

		const latest = await storage.listVersions!({ revision, path, page: 1 });
		const earlier = await storage.listVersions!({ revision, path, page: 2 });

		expect(latest.hasMore).toBe(true);
		expect(latest.versions.map((version) => version.revision)).toEqual(revisions.toReversed());
		expect(earlier).toEqual({
			hasMore: false,
			versions: [
				{
					revision: first,
					author: { name: "Someone", email: "someone@example.org" },
					at: "2026-01-01T10:00:00Z",
				},
			],
		});
		expect(await storage.read(first, path)).toEqual({ title: "A" });
	});

	test("resolves refs, and reuses them for the ttl", async () => {
		let now = 0;
		const { github, storage } = setup({ now: () => now });

		expect(await storage.resolve("main")).toBe(github.ref("main"));
		expect(await storage.resolve("missing")).toBeUndefined();

		await storage.resolve("main");
		expect(count(github.requests, "GET /git/ref/heads/main")).toBe(1);

		const pushed = github.push("main", { "content/news/c/index.json": "{}" });
		now += 60_001;

		expect(await storage.resolve("main")).toBe(pushed);
		expect(count(github.requests, "GET /git/ref/heads/main")).toBe(2);
	});

	test("lists entry directories, and reads entries", async () => {
		const { storage } = setup();
		const revision = (await storage.resolve("main"))!;

		expect(await storage.list(revision, "content/news")).toEqual(["a", "b"]);
		expect(await storage.list(revision, "content/people")).toEqual([]);
		expect(await storage.read(revision, "content/news/a")).toEqual({ title: "A" });
		expect(await storage.read(revision, "content/news/missing")).toBeUndefined();
	});

	test("fetches a revision's tree once, and only blobs which changed", async () => {
		let now = 0;
		const { github, storage } = setup({ now: () => now });
		const first = (await storage.resolve("main"))!;

		await Promise.all([
			storage.read(first, "content/news/a"),
			storage.read(first, "content/news/b"),
		]);
		await storage.read(first, "content/news/a");
		await storage.list(first, "content/news");

		expect(count(github.requests, "GET /git/trees/")).toBe(1);
		expect(count(github.requests, "POST /graphql")).toBe(1);
		expect(count(github.requests, "GET /git/blobs/")).toBe(0);

		const second = github.push("main", {
			"content/news/b/index.json": JSON.stringify({ title: "B2" }),
		});
		now += 60_001;
		await storage.resolve("main");

		expect(await storage.read(second, "content/news/a")).toEqual({ title: "A" });
		expect(await storage.read(second, "content/news/b")).toEqual({ title: "B2" });
		expect(count(github.requests, "GET /git/trees/")).toBe(2);
		expect(count(github.requests, "GET /git/blobs/")).toBe(1);
	});

	test("reads many entries in batches, and large ones on their own", async () => {
		const large = "x".repeat(600_000);
		const ids = Array.from({ length: 250 }, (_, index) => `entry-${String(index)}`);
		const github = createFakeGitHub({
			files: {
				...Object.fromEntries(
					ids.map((id) => [`content/news/${id}/index.json`, JSON.stringify({ title: id })]),
				),
				"content/news/large/index.json": JSON.stringify({ title: large }),
			},
		});
		const client = createGitHubClient({
			repository: "owner/repo",
			auth: createStaticTokenProvider("token"),
			fetch: github.fetch,
		});
		const storage = createGitHubStorage({ client });
		const revision = (await storage.resolve("main"))!;

		const entries = await Promise.all(
			[...ids, "large"].map((id) => storage.read(revision, `content/news/${id}`)),
		);

		expect(entries).toEqual([...ids, large].map((title) => ({ title })));
		expect(count(github.requests, "POST /graphql")).toBe(3);
		expect(count(github.requests, "GET /git/blobs/")).toBe(1);
	});

	test("commits changes atomically, with the editor as author", async () => {
		const { github, storage } = setup();
		const base = (await storage.resolve("main"))!;

		const result = await storage.commit({
			ref: "main",
			expectedRevision: base,
			changes: [
				{ type: "put", path: "content/news/c", data: { title: "C" } },
				{ type: "delete", path: "content/news/a" },
			],
			message: "Update news",
			author,
		});

		const revision = result.unwrap();

		expect(github.ref("main")).toBe(revision);
		expect(github.commit(revision)).toMatchObject({
			parents: [base],
			message: "Update news",
			author,
			committer,
		});
		expect(github.file("main", "content/news/c/index.json")).toBe('{\n\t"title": "C"\n}\n');
		expect(github.file("main", "content/news/a/index.json")).toBeUndefined();
		expect(github.file("main", "content/news/a/image.jpg")).toBeUndefined();
		expect(github.file("main", "src/pages/index.astro")).toBe("code");

		/** The new revision is known without asking github. */
		const refRequests = count(github.requests, "GET /git/ref/");
		expect(await storage.resolve("main")).toBe(revision);
		expect(count(github.requests, "GET /git/ref/")).toBe(refRequests);
	});

	test("a later change to the same entry wins", async () => {
		const { github, storage } = setup();
		const base = (await storage.resolve("main"))!;

		await storage.commit({
			ref: "main",
			expectedRevision: base,
			changes: [
				{ type: "delete", path: "content/news/a" },
				{ type: "put", path: "content/news/a", data: { title: "A2" } },
			],
			message: "Replace a",
			author,
		});

		expect(github.file("main", "content/news/a/index.json")).toBe('{\n\t"title": "A2"\n}\n');
		expect(github.file("main", "content/news/a/image.jpg")).toBeUndefined();
	});

	test("fails with a conflict if the ref has moved on", async () => {
		const { github, storage } = setup();
		const base = (await storage.resolve("main"))!;
		const pushed = github.push("main", {
			"content/news/b/index.json": JSON.stringify({ title: "B2" }),
		});

		const result = await storage.commit({
			ref: "main",
			expectedRevision: base,
			changes: [{ type: "put", path: "content/news/c", data: { title: "C" } }],
			message: "Add c",
			author,
		});

		expect(result.isErr() && ConflictError.is(result.error)).toBe(true);
		expect(github.ref("main")).toBe(pushed);
		/** The stale ref is not reused. */
		expect(await storage.resolve("main")).toBe(pushed);
	});

	test("fails with a conflict if the ref was deleted", async () => {
		const { storage } = setup();
		const main = (await storage.resolve("main"))!;
		await storage.createRef("cms/drafts/x", main);
		await storage.deleteRef("cms/drafts/x");

		const result = await storage.commit({
			ref: "cms/drafts/x",
			expectedRevision: main,
			changes: [{ type: "put", path: "content/news/c", data: { title: "C" } }],
			message: "Add c",
			author,
		});

		expect(result.isErr() && ConflictError.is(result.error)).toBe(true);
	});

	test("throws if github refuses a ref write, rather than reporting a conflict", async () => {
		const { github, storage } = setup();
		const base = (await storage.resolve("main"))!;
		github.protect("main");
		github.protect("cms/drafts/x");

		const rejections = await Promise.all([
			getRejection(
				storage.commit({
					ref: "main",
					expectedRevision: base,
					changes: [{ type: "put", path: "content/news/c", data: { title: "C" } }],
					message: "Add c",
					author,
				}),
			),
			getRejection(storage.createRef("cms/drafts/x", base)),
			getRejection(storage.deleteRef("main")),
		]);

		for (const error of rejections) {
			expect(String(error)).toContain("Repository rule violations found");
		}
		expect(github.ref("main")).toBe(base);
	});

	test("throws if github does not find the ref when writing it", async () => {
		const { github } = setup();
		const client = createGitHubClient({
			repository: "owner/repo",
			auth: createStaticTokenProvider("token"),
			fetch: (url, init) =>
				init?.method === "PATCH"
					? Promise.resolve(Response.json({ message: "Not Found" }, { status: 404 }))
					: github.fetch(url, init),
		});
		const storage = createGitHubStorage({ client });

		const rejection = await getRejection(
			storage.commit({
				ref: "main",
				expectedRevision: (await storage.resolve("main"))!,
				changes: [{ type: "put", path: "content/news/c", data: { title: "C" } }],
				message: "Add c",
				author,
			}),
		);

		expect(rejection).toBeInstanceOf(RefNotFoundError);
		expect(rejection).toMatchObject({ ref: "main" });
	});

	test("lists changed paths between revisions", async () => {
		const { github, storage } = setup();
		const before = (await storage.resolve("main"))!;
		const after = github.push("main", {
			"content/news/a/image.jpg": null,
			"content/news/b/index.json": JSON.stringify({ title: "B2" }),
			"content/news/c/index.json": "{}",
		});

		expect(await storage.diff(before, after)).toEqual([
			"content/news/a/image.jpg",
			"content/news/b/index.json",
			"content/news/c/index.json",
		]);
	});
});

test("trusts its own ref writes over lagging reads, for a while", async () => {
	let time = 0;
	const github = createFakeGitHub({ files: { "content/news/a/index.json": "{}" } });
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("t"),
		fetch: github.fetch,
	});
	const storage = createGitHubStorage({ client, refTtl: 0, now: () => time });
	const main = (await storage.resolve("main"))!;

	await storage.createRef("cms/drafts/x", main);
	await storage.deleteRef("cms/drafts/x");

	/** As if github still answered with the deleted ref, like it does for a few seconds. */
	await client.request({
		method: "POST",
		path: "/git/refs",
		body: { ref: "refs/heads/cms/drafts/x", sha: main },
	});

	expect(await storage.resolve("cms/drafts/x")).toBeUndefined();

	time += 30_001;

	expect(await storage.resolve("cms/drafts/x")).toBe(main);
});

test("commits and reads binary files", async () => {
	const { github, storage } = setup();
	const base = (await storage.resolve("main"))!;
	const content = new Uint8Array([0, 255, 1, 254, 137, 80, 78, 71]);

	const revision = (
		await storage.commit({
			ref: "main",
			expectedRevision: base,
			changes: [
				{ type: "put-file", path: "content/media/photo-a1/photo.png", content },
				{ type: "put", path: "content/media/photo-a1", data: { filename: "photo.png" } },
			],
			message: "Upload",
			author,
		})
	).unwrap();

	expect(await storage.readFile(revision, "content/media/photo-a1/photo.png")).toEqual(content);
	expect(await storage.readFile(revision, "content/media/photo-a1/missing.png")).toBeUndefined();
	expect(await storage.list(revision, "content/media")).toEqual(["photo-a1"]);
	expect(github.requests.filter((request) => request === "POST /git/blobs")).toHaveLength(1);
	/** The storage has the file already, and does not download it again. */
	expect(count(github.requests, "GET /git/blobs/")).toBe(0);
});

test("does not download anything after a commit", async () => {
	const { github, storage } = setup();
	const base = (await storage.resolve("main"))!;
	const content = new Uint8Array([0, 255, 1]);

	const revision = (
		await storage.commit({
			ref: "main",
			expectedRevision: base,
			changes: [
				{ type: "put", path: "content/news/a", data: { title: "Ä" } },
				{ type: "put", path: "content/news/c", data: { title: "C" } },
				{ type: "put-file", path: "content/news/c/c.png", content },
				{ type: "delete", path: "content/news/b" },
			],
			message: "Save",
			author,
		})
	).unwrap();

	const requests = github.requests.length;

	expect(await storage.list(revision, "content/news")).toEqual(["a", "c"]);
	expect(await storage.read(revision, "content/news/a")).toEqual({ title: "Ä" });
	expect(await storage.read(revision, "content/news/b")).toBeUndefined();
	expect(await storage.readFile(revision, "content/news/c/c.png")).toEqual(content);
	const changed = await storage.diff(base, revision);
	expect(github.requests).toHaveLength(requests);

	/** The previous revision is not affected. */
	expect(await storage.read(base, "content/news/a")).toEqual({ title: "A" });

	/** The same as what github has. */
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("token"),
		fetch: github.fetch,
	});
	const other = createGitHubStorage({ client });
	expect(await other.diff(base, revision)).toEqual(changed);
	expect(await other.read(revision, "content/news/a")).toEqual({ title: "Ä" });

	/** Based on the tree which was not downloaded. */
	const second = (
		await storage.commit({
			ref: "main",
			expectedRevision: revision,
			changes: [{ type: "delete", path: "content/news/c" }],
			message: "Delete",
			author,
		})
	).unwrap();
	expect(await other.list(second, "content/news")).toEqual(["a"]);
	expect(await other.readFile(second, "content/news/c/c.png")).toBeUndefined();
});

describe("lists of refs", () => {
	const prefix = "cms/drafts/";
	const matching = "GET /git/matching-refs/";

	function setupTwo() {
		let time = 0;
		const { github, storage } = setup({ now: () => time });
		const other = createGitHubStorage({
			client: createGitHubClient({
				repository: "owner/repo",
				auth: createStaticTokenProvider("token"),
				fetch: github.fetch,
			}),
		});
		const listNames = async (options?: { isFresh?: boolean }) =>
			(await storage.listRefs(prefix, options)).map(({ ref }) => ref.slice(prefix.length));

		return {
			github,
			storage,
			other,
			listNames,
			main: github.ref("main")!,
			wait(milliseconds: number) {
				time += milliseconds;
			},
		};
	}

	test("are reused for the ttl, and then checked with a conditional request", async () => {
		const { github, other, listNames, main, wait } = setupTwo();
		await other.createRef(`${prefix}a`, main);

		expect(await Promise.all([listNames(), listNames()])).toEqual([["a"], ["a"]]);
		expect(count(github.requests, matching)).toBe(1);

		wait(10_001);
		expect(await listNames()).toEqual(["a"]);
		expect(count(github.requests, matching)).toBe(2);
		expect(github.statuses.at(-1)).toBe(304);

		await other.createRef(`${prefix}b`, main);
		expect(await listNames()).toEqual(["a"]);
		expect(await listNames({ isFresh: true })).toEqual(["a", "b"]);
		await other.deleteRef(`${prefix}a`);
		wait(10_001);
		expect(await listNames()).toEqual(["b"]);
	});

	test("include changes by the same process right away", async () => {
		const { github, storage, listNames, main } = setupTwo();
		expect(await listNames()).toEqual([]);

		await storage.createRef(`${prefix}b`, main);
		await storage.createRef(`${prefix}a`, main);
		expect(await listNames()).toEqual(["a", "b"]);

		const revision = (
			await storage.commit({
				ref: `${prefix}a`,
				expectedRevision: main,
				changes: [{ type: "put", path: "content/news/a", data: {} }],
				message: "Save",
				author,
			})
		).unwrap();
		await storage.deleteRef(`${prefix}b`);

		expect(await storage.listRefs(prefix)).toEqual([{ ref: `${prefix}a`, revision }]);
		expect(count(github.requests, matching)).toBe(1);
	});

	test("include newer changes by another process, if they are fresh", async () => {
		const { storage, other, main, wait } = setupTwo();
		const ref = `${prefix}a`;
		const save = async (target: typeof storage, expectedRevision: string, title: string) =>
			(
				await target.commit({
					ref,
					expectedRevision,
					changes: [{ type: "put", path: "content/news/a", data: { title } }],
					message: "Save",
					author,
				})
			).unwrap();

		await storage.createRef(ref, main);
		const first = await save(storage, main, "First");
		const second = await save(other, first, "Second");

		wait(15_000);
		expect(await storage.listRefs(prefix, { isFresh: true })).toEqual([{ ref, revision: second }]);
		/** Not the one it wrote itself anymore. */
		expect(await storage.listRefs(prefix)).toEqual([{ ref, revision: second }]);
		expect(await storage.resolve(ref)).toBe(second);

		await storage.deleteRef(ref);
		expect(await storage.listRefs(prefix, { isFresh: true })).toEqual([]);
		await other.createRef(ref, main);
		const recreated = await save(other, main, "Again");
		expect(await storage.listRefs(prefix, { isFresh: true })).toEqual([
			{ ref, revision: recreated },
		]);
	});

	test("are not older than changes by the same process, when github is behind", async () => {
		const { github, storage, main } = setupTwo();
		const ref = `${prefix}a`;
		await storage.createRef(ref, main);

		const revisions = [main];
		for (const title of ["First", "Second"]) {
			revisions.push(
				// oxlint-disable-next-line no-await-in-loop
				(
					await storage.commit({
						ref,
						expectedRevision: revisions.at(-1)!,
						changes: [{ type: "put", path: "content/news/a", data: { title } }],
						message: "Save",
						author,
					})
				).unwrap(),
			);
		}

		for (const outdated of revisions.slice(0, -1)) {
			github.reset(ref, outdated);
			// oxlint-disable-next-line no-await-in-loop
			expect(await storage.listRefs(prefix, { isFresh: true })).toEqual([
				{ ref, revision: revisions.at(-1)! },
			]);
		}

		await storage.deleteRef(ref);
		for (const outdated of revisions) {
			github.reset(ref, outdated);
			// oxlint-disable-next-line no-await-in-loop
			expect(await storage.listRefs(prefix, { isFresh: true })).toEqual([]);
		}
	});

	test("are not older than a conflict", async () => {
		const { github, storage, listNames, main } = setupTwo();
		expect(await listNames()).toEqual([]);

		await storage.createRef(`${prefix}a`, main);
		github.push(`${prefix}a`, { "content/news/a/index.json": "{}" });

		const result = await storage.commit({
			ref: `${prefix}a`,
			expectedRevision: main,
			changes: [{ type: "put", path: "content/news/a", data: { title: "Mine" } }],
			message: "Save",
			author,
		});

		expect(result.isErr()).toBe(true);
		expect(await listNames()).toEqual(["a"]);
	});
});

describe("revisions other than the published one", () => {
	const title = (value: string) => JSON.stringify({ title: value });

	test("are read without their tree, in one request", async () => {
		const { github, storage } = setup();
		const main = (await storage.resolve("main"))!;
		const revisions = ["a", "b"].map((id) => {
			github.reset(id, main);

			return github.push(id, { [`content/news/${id}/index.json`]: title(`Draft ${id}`) });
		});
		const requests = github.requests.length;
		const readAll = () =>
			Promise.all(
				revisions.flatMap((revision, index) => [
					storage.read(revision, `content/news/${["a", "b"][index]!}`),
					storage.read(revision, ".cms/review"),
				]),
			);

		expect(await readAll()).toEqual([
			{ title: "Draft a" },
			undefined,
			{ title: "Draft b" },
			undefined,
		]);
		await readAll();
		expect(github.requests.slice(requests)).toEqual(["POST /graphql"]);
	});

	test("are read from the tree if it is there anyway", async () => {
		const { github, storage } = setup();
		await storage.resolve("main");
		const revision = github.push("main", { "content/news/a/index.json": title("A2") });

		await storage.list(revision, "content/news");
		const requests = github.requests.length;
		expect(await storage.read(revision, "content/news/missing")).toBeUndefined();
		expect(github.requests).toHaveLength(requests);
	});

	test("fail if they do not exist, instead of looking empty", async () => {
		const { storage } = setup();

		for (const revision of ["0".repeat(40), "main"]) {
			// oxlint-disable-next-line no-await-in-loop
			const error = await getRejection(storage.read(revision, "content/news/a"));
			expect(RevisionNotFoundError.is(error)).toBe(true);
		}
	});

	test("have large entries, which the graphql api leaves out", async () => {
		const { github, storage } = setup();
		await storage.resolve("main");
		const large = "x".repeat(600_000);
		const revision = github.push("main", { "content/news/a/index.json": title(large) });

		expect(await storage.read(revision, "content/news/a")).toEqual({ title: large });
	});
});
