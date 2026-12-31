import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";

import { createComments } from "../src/comments.ts";
import { createDrafts, getDraftRef, parseDraftRef } from "../src/drafts.ts";
import { createReader } from "../src/reader.ts";
import { collection, defineConfig, fields } from "../src/schema/index.ts";
import { createFilesystemStorage } from "../src/storage/filesystem.ts";
import { createGitHubClient, createStaticTokenProvider } from "../src/github/client.ts";
import { createGitHubStorage } from "../src/storage/github/storage.ts";
import { EntryNotFoundError, resolveTarget } from "../src/target.ts";
import { EntryConflictError, EntryExistsError } from "../src/writer.ts";
import { createFakeGitHub } from "./github/fake-github.ts";
import { getRejection } from "./helpers.ts";

const config = defineConfig({
	collections: {
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { title: fields.text({ label: "Title" }) },
		}),
	},
});

const author = { name: "Jane Doe", email: "jane@example.org" };
const actor = { role: "editor", identity: author } as const;
const a = { kind: "collection", collection: "news", id: "a" } as const;
const b = { kind: "collection", collection: "news", id: "b" } as const;
const draftOfA = "cms/drafts/collections/news/a";

function setup() {
	const github = createFakeGitHub({
		files: { "content/news/a/index.json": JSON.stringify({ title: "A" }) },
	});
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("t"),
		fetch: github.fetch,
	});
	const storage = createGitHubStorage({ client, refTtl: 0 });
	const drafts = createDrafts({ config, storage });

	const file = (ref: string, entry: string) => {
		const content = github.file(ref, `content/news/${entry}/index.json`);
		return content != null ? (JSON.parse(content) as unknown) : undefined;
	};

	return { github, storage, drafts, file };
}

test("draft refs round-trip", () => {
	expect(getDraftRef("cms/drafts/", resolveTarget(config, a).unwrap())).toBe(draftOfA);
	expect(parseDraftRef("cms/drafts/", draftOfA)).toEqual(a);
	expect(parseDraftRef("cms/drafts/", "cms/drafts/singletons/settings")).toEqual({
		kind: "singleton",
		singleton: "settings",
	});
	expect(parseDraftRef("cms/drafts/", "cms/drafts/collections/news")).toBeUndefined();
	expect(parseDraftRef("cms/drafts/", "main")).toBeUndefined();
});

describe("drafts", () => {
	test("ids which are not valid never reach another branch", async () => {
		const { github, drafts } = setup();
		const revision = github.ref("main")!;

		for (const id of ["../../../../main", "..", "a/b"]) {
			const target = { ...a, id };

			for (const result of [
				// oxlint-disable-next-line no-await-in-loop
				await drafts.discard({ target, revision, actor }),
				// oxlint-disable-next-line no-await-in-loop
				await drafts.withdrawReview({ target, revision, actor }),
			]) {
				expect(result.isErr() && EntryNotFoundError.is(result.error)).toBe(true);
			}
		}

		expect(github.ref("main")).toBe(revision);
		expect(github.requests).toEqual([]);
	});

	test("saving creates a draft, and leaves the published version alone", async () => {
		const { github, drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;

		const saved = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();

		expect(github.ref(draftOfA)).toBe(saved.revision);
		expect(github.commit(saved.revision)).toMatchObject({
			message: 'content: draft news "A2"',
			author,
		});
		expect(file("main", "a")).toEqual({ title: "A" });
		expect(file(draftOfA, "a")).toEqual({ title: "A2" });
		expect(await drafts.load(a)).toEqual({
			published: { revision: published, data: { title: "A" } },
			draft: { revision: saved.revision, data: { title: "A2" } },
		});
		expect((await drafts.list()).map((draft) => draft.path)).toEqual(["content/news/a"]);
	});

	test("saving again updates the draft, unless someone else saved in the meantime", async () => {
		const { drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;
		const first = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();

		const second = await drafts.save({
			target: a,
			data: { title: "A3" },
			revision: first.revision,
			actor,
		});
		expect(second.isOk()).toBe(true);
		expect(file(draftOfA, "a")).toEqual({ title: "A3" });

		/** Based on the first save, which the second one changed. */
		const stale = await drafts.save({
			target: a,
			data: { title: "A4" },
			revision: first.revision,
			actor,
		});
		expect(stale.isErr() && EntryConflictError.is(stale.error)).toBe(true);
		expect(file(draftOfA, "a")).toEqual({ title: "A3" });
	});

	test("starting a draft fails if the published version changed since loading", async () => {
		const { github, drafts } = setup();
		const published = (await drafts.load(a)).published.revision;
		github.push("main", { "content/news/a/index.json": JSON.stringify({ title: "Changed" }) });

		const result = await drafts.save({
			target: a,
			data: { title: "A2" },
			revision: published,
			actor,
		});

		expect(result.isErr() && EntryConflictError.is(result.error)).toBe(true);
		expect(github.ref(draftOfA)).toBeUndefined();
	});

	test("publishing writes to main, and deletes the draft - also after unrelated publishes", async () => {
		const { github, drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;
		const draft = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();
		github.push("main", { "content/news/other/index.json": JSON.stringify({ title: "Other" }) });

		const result = await drafts.publish({
			target: a,
			data: { title: "A3" },
			revision: draft.revision,
			actor,
		});

		expect(result.isOk()).toBe(true);
		expect(file("main", "a")).toEqual({ title: "A3" });
		expect(file("main", "other")).toEqual({ title: "Other" });
		expect(github.commit(github.ref("main")!)).toMatchObject({
			message: 'content: publish news "A3"',
		});
		expect(github.ref(draftOfA)).toBeUndefined();
	});

	test("publishing fails if the published version changed since the draft was started", async () => {
		const { github, drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;
		const draft = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();
		github.push("main", { "content/news/a/index.json": JSON.stringify({ title: "Changed" }) });

		const result = await drafts.publish({
			target: a,
			data: { title: "A2" },
			revision: draft.revision,
			actor,
		});

		expect(result.isErr() && EntryConflictError.is(result.error)).toBe(true);
		expect(file("main", "a")).toEqual({ title: "Changed" });
		expect(github.ref(draftOfA)).toBe(draft.revision);
	});

	test("publishing without a draft saves directly", async () => {
		const { github, drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;

		const result = await drafts.publish({
			target: a,
			data: { title: "A2" },
			revision: published,
			actor,
		});

		expect(result.isOk()).toBe(true);
		expect(file("main", "a")).toEqual({ title: "A2" });
		expect(github.ref(draftOfA)).toBeUndefined();
	});

	test("publishing without data publishes the draft as it was saved", async () => {
		const { github, drafts, file } = setup();
		const { revision } = (await drafts.load(a)).published;

		const missing = await drafts.publish({ target: a, revision, actor });
		expect(missing.isErr() && EntryNotFoundError.is(missing.error)).toBe(true);

		const first = (
			await drafts.save({ target: a, data: { title: "A2" }, revision, actor })
		).unwrap();
		const second = (
			await drafts.save({ target: a, data: { title: "A3" }, revision: first.revision, actor })
		).unwrap();

		/** Someone saved the draft again since it was listed. */
		const outdated = await drafts.publish({ target: a, revision: first.revision, actor });
		expect(outdated.isErr() && outdated.error).toMatchObject({ code: "entry-changed" });
		expect(file("main", "a")).toEqual({ title: "A" });

		const result = await drafts.publish({ target: a, revision: second.revision, actor });
		expect(result.isOk()).toBe(true);
		expect(file("main", "a")).toEqual({ title: "A3" });
		expect(github.ref(draftOfA)).toBeUndefined();
	});

	test("new entries can be drafted, and published", async () => {
		const { drafts, file } = setup();
		const published = (await drafts.load(b)).published.revision;

		const draft = (
			await drafts.save({ target: b, data: { title: "B" }, revision: published, actor })
		).unwrap();
		expect(file("main", "b")).toBeUndefined();
		expect((await drafts.load(b)).published.data).toBeUndefined();

		const result = await drafts.publish({
			target: b,
			data: { title: "B" },
			revision: draft.revision,
			actor,
		});
		expect(result.isOk()).toBe(true);
		expect(file("main", "b")).toEqual({ title: "B" });
	});

	test("new entries fail if someone else created one with the same id in the meantime", async () => {
		const { github, drafts } = setup();
		/** The editor opens "new entry" ... */
		const loaded = (await drafts.load(b)).published.revision;
		/** ... while someone else publishes "b". */
		github.push("main", { "content/news/b/index.json": JSON.stringify({ title: "Taken" }) });

		const draft = await drafts.save({ target: b, data: { title: "B" }, revision: loaded, actor });
		const published = await drafts.publish({
			target: b,
			data: { title: "B" },
			revision: loaded,
			actor,
		});

		expect(draft.isErr() && EntryExistsError.is(draft.error)).toBe(true);
		expect(published.isErr() && EntryExistsError.is(published.error)).toBe(true);
	});

	test("new entries fail if there already was one with the same id", async () => {
		const { github, drafts, file } = setup();
		const taken = { title: "Taken" };
		github.push("main", { "content/news/b/index.json": JSON.stringify(taken) });
		const { revision } = (await drafts.load(b)).published;
		const params = { target: b, data: { title: "B" }, revision, actor, isNew: true };

		const draft = await drafts.save(params);
		const published = await drafts.publish(params);

		expect(draft.isErr() && EntryExistsError.is(draft.error)).toBe(true);
		expect(published.isErr() && EntryExistsError.is(published.error)).toBe(true);
		expect(file("main", "b")).toEqual(taken);
		expect((await drafts.load(b)).draft).toBeUndefined();
	});

	test("new entries fail if there is a draft with the same id", async () => {
		const { drafts } = setup();
		const { revision } = (await drafts.load(b)).published;
		const params = { target: b, data: { title: "B" }, revision, actor, isNew: true };
		expect((await drafts.save(params)).isOk()).toBe(true);

		const again = await drafts.save({ ...params, data: { title: "C" } });
		const published = await drafts.publish({ ...params, data: { title: "C" } });

		expect(again.isErr() && EntryExistsError.is(again.error)).toBe(true);
		expect(published.isErr() && EntryExistsError.is(published.error)).toBe(true);
		expect((await drafts.load(b)).draft?.data).toEqual({ title: "B" });
	});

	test("discarding deletes the draft, unless someone else changed it", async () => {
		const { github, drafts } = setup();
		const published = (await drafts.load(a)).published.revision;
		const first = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();
		const second = (
			await drafts.save({ target: a, data: { title: "A3" }, revision: first.revision, actor })
		).unwrap();

		const stale = await drafts.discard({ target: a, revision: first.revision, actor });
		expect(stale.isErr()).toBe(true);
		expect(github.ref(draftOfA)).toBe(second.revision);

		expect((await drafts.discard({ target: a, revision: second.revision, actor })).isOk()).toBe(
			true,
		);
		expect(github.ref(draftOfA)).toBeUndefined();
	});

	test("review requests are kept in the draft, while it is saved again, until withdrawn", async () => {
		const { github, drafts } = setup();
		const now = new Date("2026-10-19T12:00:00Z");
		const published = (await drafts.load(a)).published.revision;
		const draft = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();

		const requested = (
			await drafts.requestReview({ target: a, revision: draft.revision, actor, now })
		).unwrap();

		const review = {
			status: "requested",
			requestedBy: author,
			requestedAt: "2026-10-19T12:00:00.000Z",
		} as const;
		expect(github.commit(requested)).toMatchObject({
			message: 'content: request-review news "A2"',
			author,
		});
		expect((await drafts.load(a)).draft).toEqual({
			revision: requested,
			data: { title: "A2" },
			review,
		});
		expect(github.file("main", ".cms/review/index.json")).toBeUndefined();

		const saved = (
			await drafts.save({ target: a, data: { title: "A3" }, revision: requested, actor })
		).unwrap();
		expect(await drafts.getReview({ target: a, revision: saved.revision })).toEqual(review);

		const withdrawn = (
			await drafts.withdrawReview({ target: a, revision: saved.revision, actor })
		).unwrap();
		expect(await drafts.getReview({ target: a, revision: withdrawn })).toBeUndefined();
		expect((await drafts.load(a)).draft?.data).toEqual({ title: "A3" });

		/** Withdrawing again changes nothing. */
		expect((await drafts.withdrawReview({ target: a, revision: withdrawn, actor })).unwrap()).toBe(
			withdrawn,
		);
		expect(github.ref(draftOfA)).toBe(withdrawn);
	});

	test("review requests need an unchanged draft, and go away with it when published", async () => {
		const { github, drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;

		const missing = await drafts.requestReview({ target: a, revision: published, actor });
		expect(missing.isErr() && EntryNotFoundError.is(missing.error)).toBe(true);

		const first = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();
		const second = (
			await drafts.save({ target: a, data: { title: "A3" }, revision: first.revision, actor })
		).unwrap();

		const stale = await drafts.requestReview({ target: a, revision: first.revision, actor });
		expect(stale.isErr() && EntryConflictError.is(stale.error)).toBe(true);

		const requested = (
			await drafts.requestReview({ target: a, revision: second.revision, actor })
		).unwrap();
		expect(
			(
				await drafts.publish({ target: a, data: { title: "A3" }, revision: requested, actor })
			).isOk(),
		).toBe(true);

		expect(github.ref(draftOfA)).toBeUndefined();
		expect(file("main", "a")).toEqual({ title: "A3" });
		expect(github.file("main", ".cms/review/index.json")).toBeUndefined();
	});

	test("approvals end when the content changes, and requested changes when a review is requested again", async () => {
		const { github, drafts } = setup();
		const now = new Date("2026-10-19T12:00:00Z");
		const contributor = {
			role: "contributor",
			identity: { name: "Con", email: "con@example.org" },
		} as const;
		const getReview = async () => (await drafts.load(a)).draft?.review;
		const save = async (title: string, revision: string) =>
			(await drafts.save({ target: a, data: { title }, revision, actor })).unwrap().revision;

		const saved = await save("A2", (await drafts.load(a)).published.revision);

		const missing = await drafts.approve({ target: a, revision: saved, actor });
		expect(missing.isErr() && missing.error).toMatchObject({ code: "no-review" });

		const request = { target: a, actor: contributor, now };
		const requested = (await drafts.requestReview({ ...request, revision: saved })).unwrap();

		for (const result of [
			await drafts.approve({ ...request, revision: requested }),
			await drafts.requestChanges({ ...request, revision: requested, note: "No." }),
		]) {
			expect(result.isErr() && result.error._tag).toBe("ForbiddenError");
		}

		const outdated = await drafts.approve({ target: a, revision: saved, actor });
		expect(outdated.isErr() && EntryConflictError.is(outdated.error)).toBe(true);

		const approved = (
			await drafts.approve({ target: a, revision: requested, actor, now })
		).unwrap();
		const at = now.toISOString();
		const requestedBy = contributor.identity;
		expect(github.commit(approved)).toMatchObject({ message: 'content: approve news "A2"' });
		expect(await getReview()).toEqual({
			status: "approved",
			requestedBy,
			requestedAt: at,
			decision: { by: author, at },
		});

		const unchanged = await save("A2", approved);
		expect((await getReview())?.status).toBe("approved");

		const changed = await save("A3", unchanged);
		expect(await getReview()).toEqual({ status: "requested", requestedBy, requestedAt: at });

		const sentBack = (
			await drafts.requestChanges({ target: a, revision: changed, actor, now, note: "Shorter." })
		).unwrap();
		const fixed = await save("A", sentBack);
		expect(await getReview()).toEqual({
			status: "changes-requested",
			requestedBy,
			requestedAt: at,
			decision: { by: author, at, note: "Shorter." },
		});

		await drafts.requestReview({ ...request, revision: fixed });
		expect((await getReview())?.status).toBe("requested");
	});

	test("removing deletes the published entry and its draft, or just a draft", async () => {
		const { github, drafts, file } = setup();
		const published = (await drafts.load(a)).published.revision;
		const draft = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();

		expect((await drafts.remove({ target: a, revision: draft.revision, actor })).isOk()).toBe(true);
		expect(file("main", "a")).toBeUndefined();
		expect(github.ref(draftOfA)).toBeUndefined();

		const main = (await drafts.load(b)).published.revision;
		const draftOfB = (
			await drafts.save({ target: b, data: { title: "B" }, revision: main, actor })
		).unwrap();
		const commits = github.ref("main");

		expect((await drafts.remove({ target: b, revision: draftOfB.revision, actor })).isOk()).toBe(
			true,
		);
		expect(github.ref("cms/drafts/collections/news/b")).toBeUndefined();
		/** Nothing to delete on main. */
		expect(github.ref("main")).toBe(commits);
	});

	test("previews read drafts instead of published entries, including new ones", async () => {
		const { storage, drafts } = setup();
		const published = (await drafts.load(a)).published.revision;
		await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor });
		await drafts.save({ target: b, data: { title: "B" }, revision: published, actor });

		const list = await drafts.list();
		const preview = createReader({
			config,
			storage,
			overlays: list.map(({ path, revision }) => {
				return { path, revision };
			}),
		});
		const reader = createReader({ config, storage });

		expect((await preview.list("news")).map((entry) => entry.data.title)).toEqual(["A2", "B"]);
		expect((await reader.list("news")).map((entry) => entry.data.title)).toEqual(["A"]);
		expect(await preview.entry("news", "b")).toMatchObject({ data: { title: "B" } });
		expect(await reader.entry("news", "b")).toBeUndefined();
	});
});

describe("drafts with filesystem storage", () => {
	let root: string | undefined;

	afterEach(async () => {
		if (root != null) {
			await rm(root, { force: true, recursive: true });
		}
	});

	test("saves, previews, publishes, and discards", async () => {
		root = await mkdtemp(path.join(tmpdir(), "cms-drafts-"));
		await Bun.write(path.join(root, "content/news/a/index.json"), JSON.stringify({ title: "A" }));

		const storage = createFilesystemStorage({ root });
		const drafts = createDrafts({ config, storage });
		const read = async (entry: string) =>
			Bun.file(path.join(root!, `content/news/${entry}/index.json`)).json() as Promise<unknown>;

		const published = (await drafts.load(a)).published.revision;
		const draft = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();
		const newDraft = (
			await drafts.save({ target: b, data: { title: "B" }, revision: published, actor })
		).unwrap();

		expect(await read("a")).toEqual({ title: "A" });
		expect((await drafts.list()).map((item) => item.ref)).toEqual([
			"cms/drafts/collections/news/a",
			"cms/drafts/collections/news/b",
		]);

		const preview = createReader({
			config,
			storage,
			overlays: (await drafts.list()).map(({ path, revision }) => {
				return { path, revision };
			}),
		});
		expect((await preview.list("news")).map((entry) => entry.data.title)).toEqual(["A2", "B"]);

		expect(
			(
				await drafts.publish({ target: a, data: { title: "A2" }, revision: draft.revision, actor })
			).isOk(),
		).toBe(true);
		expect(await read("a")).toEqual({ title: "A2" });

		expect((await drafts.discard({ target: b, revision: newDraft.revision, actor })).isOk()).toBe(
			true,
		);
		expect(await drafts.list()).toEqual([]);
		expect(await Bun.file(path.join(root, "content/news/b/index.json")).exists()).toBe(false);
	});

	test("requests, and withdraws, reviews", async () => {
		root = await mkdtemp(path.join(tmpdir(), "cms-drafts-"));
		await Bun.write(path.join(root, "content/news/a/index.json"), JSON.stringify({ title: "A" }));

		const storage = createFilesystemStorage({ root });
		const drafts = createDrafts({ config, storage });

		const published = (await drafts.load(a)).published.revision;
		const draft = (
			await drafts.save({ target: a, data: { title: "A2" }, revision: published, actor })
		).unwrap();

		const requested = (
			await drafts.requestReview({ target: a, revision: draft.revision, actor })
		).unwrap();
		expect((await drafts.getReview({ target: a, revision: requested }))?.requestedBy).toEqual(
			author,
		);

		/** Without a history, revisions stay the same, so this depends on the content. */
		const approved = (await drafts.approve({ target: a, revision: requested, actor })).unwrap();
		expect((await drafts.getReview({ target: a, revision: approved }))?.status).toBe("approved");
		const changed = (
			await drafts.save({ target: a, data: { title: "A3" }, revision: approved, actor })
		).unwrap();
		expect((await drafts.getReview({ target: a, revision: changed.revision }))?.status).toBe(
			"requested",
		);
		await drafts.save({ target: a, data: { title: "A2" }, revision: changed.revision, actor });

		const withdrawn = (
			await drafts.withdrawReview({ target: a, revision: requested, actor })
		).unwrap();
		expect(await drafts.getReview({ target: a, revision: withdrawn })).toBeUndefined();
		expect((await drafts.load(a)).draft?.data).toEqual({ title: "A2" });

		/** Entries of main still cannot be deleted on a draft. */
		const rejection = await getRejection(
			storage.commit({
				ref: draftOfA,
				expectedRevision: withdrawn,
				changes: [{ type: "delete", path: "content/news/a" }],
				message: "Delete a",
				author,
			}),
		);
		expect(String(rejection)).toContain("does not support deleting entries of main");
	});
});

describe("deployments which publish to different branches", () => {
	async function setupPreview(branchPrefix?: string) {
		const { github, storage, drafts, file } = setup();
		await storage.createRef("feature", github.ref("main")!);

		const previewStorage = createGitHubStorage({
			client: createGitHubClient({
				repository: "owner/repo",
				auth: createStaticTokenProvider("t"),
				fetch: github.fetch,
			}),
			refTtl: 0,
			branch: "feature",
			branchPrefix,
		});
		const previewDrafts = createDrafts({ config, storage: previewStorage });

		return {
			github,
			file,
			production: { drafts, comments: createComments({ config, storage, drafts }) },
			preview: {
				drafts: previewDrafts,
				comments: createComments({ config, storage: previewStorage, drafts: previewDrafts }),
			},
		};
	}

	test("have their own drafts with another prefix", async () => {
		const { github, file, production, preview } = await setupPreview("cms-feature/");
		const revision = (await preview.drafts.load(a)).published.revision;
		const save = { target: a, revision, actor };

		(await production.drafts.save({ ...save, data: { title: "Production" } })).unwrap();
		const saved = (await preview.drafts.save({ ...save, data: { title: "Preview" } })).unwrap();

		expect(github.ref("cms-feature/drafts/collections/news/a")).toBe(saved.revision);
		expect((await production.drafts.list()).map(({ ref }) => ref)).toEqual([draftOfA]);
		expect((await production.drafts.load(a)).draft?.data).toEqual({ title: "Production" });
		expect((await preview.drafts.load(a)).draft?.data).toEqual({ title: "Preview" });

		(await preview.drafts.publish({ target: a, revision: saved.revision, actor })).unwrap();

		expect(file("feature", "a")).toEqual({ title: "Preview" });
		expect(file("main", "a")).toEqual({ title: "A" });
		expect(await preview.drafts.list()).toEqual([]);
		expect(await production.drafts.list()).toHaveLength(1);
	});

	test("have their own comments with another prefix", async () => {
		const { production, preview } = await setupPreview("cms-feature/");

		(await preview.comments.add({ target: a, text: "Preview", actor })).unwrap();

		expect(await preview.comments.list(a)).toHaveLength(1);
		expect(await production.comments.list(a)).toEqual([]);
	});

	test("share drafts, and comments, without one", async () => {
		const { production, preview } = await setupPreview();
		const { revision } = (await preview.drafts.load(a)).published;

		(await preview.drafts.save({ target: a, data: { title: "A2" }, revision, actor })).unwrap();
		(await preview.comments.add({ target: a, text: "Preview", actor })).unwrap();

		expect(await production.drafts.list()).toHaveLength(1);
		expect(await production.comments.list(a)).toHaveLength(1);
	});

	test("cannot use a prefix which git, or other drafts, are in the way of", async () => {
		for (const prefix of ["", "cms", "/", "../", "feature/", "cms/drafts/", "cms/comments/"]) {
			// oxlint-disable-next-line no-await-in-loop
			expect(await getRejection(setupPreview(prefix))).toBeInstanceOf(Error);
		}
	});
});
