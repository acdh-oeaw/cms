import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";

import { getCommentsRef, createComments } from "../src/comments.ts";
import { createDrafts } from "../src/drafts.ts";
import { createGitHubClient, createStaticTokenProvider } from "../src/github/client.ts";
import { getCommentFields } from "../src/schema/comment-fields.ts";
import { block, collection, defineConfig, fields } from "../src/schema/index.ts";
import { createFilesystemStorage } from "../src/storage/filesystem.ts";
import { createGitHubStorage } from "../src/storage/github/storage.ts";
import type { ContentStorage } from "../src/storage/types.ts";
import { EntryNotFoundError } from "../src/target.ts";
import { createFakeGitHub } from "./github/fake-github.ts";

const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { title: fields.text({ label: "Title" }) },
		}),
		pages: collection({
			label: "Pages",
			path: "content/pages",
			slug: { from: "title" },
			fields: {
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						hero: block({ label: "Hero", fields: { image: fields.text({ label: "Image" }) } }),
					},
				}),
			},
			translatedFields: { title: fields.text({ label: "Title" }) },
		}),
	},
});

const jane = { role: "editor", identity: { name: "Jane", email: "jane@example.org" } } as const;
const joe = { role: "contributor", identity: { name: "Joe", email: "joe@example.org" } } as const;
const a = { kind: "collection", collection: "news", id: "a" } as const;
const b = { ...a, id: "b" };

function create(storage: ContentStorage) {
	return createComments({ config, storage, drafts: createDrafts({ config, storage }) });
}

function setup() {
	const github = createFakeGitHub({
		files: {
			"content/news/a/index.json": JSON.stringify({ title: "A" }),
			"content/news/b/index.json": JSON.stringify({ title: "B" }),
		},
	});
	const createStorage = () =>
		createGitHubStorage({
			client: createGitHubClient({
				repository: "owner/repo",
				auth: createStaticTokenProvider("t"),
				fetch: github.fetch,
			}),
		});

	/** Two servers, each with a cache of its own. */
	return { github, comments: create(createStorage()), others: create(createStorage()) };
}

describe("comments", () => {
	test("are on a branch of their own", async () => {
		const { github, comments } = setup();
		const main = github.ref("main");

		expect(await comments.list(a)).toEqual([]);
		expect(github.ref(getCommentsRef({}))).toBeUndefined();

		const first = new Date("2026-01-01T10:00:00Z");
		const second = new Date("2026-01-01T11:00:00Z");
		(await comments.add({ target: a, text: "Second", actor: joe, now: second })).unwrap();
		(await comments.add({ target: a, text: "First", actor: jane, now: first })).unwrap();
		(await comments.add({ target: b, text: "Other", actor: joe })).unwrap();

		expect(await comments.list(a)).toMatchObject([
			{ text: "First", author: jane.identity, at: first.toISOString() },
			{ text: "Second", author: joe.identity },
		]);
		expect(github.ref("main")).toBe(main!);
	});

	test("are all kept, if several people comment at the same time", async () => {
		const { comments, others } = setup();

		/** Both know that there is no branch for comments yet. */
		expect(await Promise.all([comments.list(a), others.list(a)])).toEqual([[], []]);

		const results = await Promise.all([
			comments.add({ target: a, text: "1", actor: jane }),
			others.add({ target: a, text: "2", actor: joe }),
			others.add({ target: b, text: "3", actor: joe }),
		]);

		expect(results.every((result) => result.isOk())).toBe(true);
		(await comments.add({ target: a, text: "4", actor: jane })).unwrap();
		expect((await comments.list(a)).map(({ text }) => text).toSorted()).toEqual(["1", "2", "4"]);
		expect(await comments.list(b)).toHaveLength(1);
	});

	test("ids which are not valid never become part of a path", async () => {
		const { github, comments } = setup();
		(await comments.add({ target: b, text: "Other", actor: jane })).unwrap();
		const [other] = await comments.list(b);
		const head = github.ref(getCommentsRef({}));

		for (const id of [`../b/${other!.id}`, "..", ""]) {
			for (const result of [
				// oxlint-disable-next-line no-await-in-loop
				await comments.remove({ target: a, id, actor: jane }),
				// oxlint-disable-next-line no-await-in-loop
				await comments.resolve({ target: a, id, actor: jane }),
			]) {
				expect(result.isErr() && EntryNotFoundError.is(result.error)).toBe(true);
			}
		}

		expect(github.ref(getCommentsRef({}))).toBe(head!);
	});

	test("resolving twice keeps who did it first", async () => {
		const { github, comments } = setup();
		(await comments.add({ target: a, text: "A", actor: jane })).unwrap();
		const [{ id } = { id: "" }] = await comments.list(a);

		(await comments.resolve({ target: a, id, actor: joe })).unwrap();
		const head = github.ref(getCommentsRef({}));
		(await comments.resolve({ target: a, id, actor: jane })).unwrap();

		expect(github.ref(getCommentsRef({}))).toBe(head!);
		expect(await comments.list(a)).toMatchObject([{ resolved: { by: joe.identity } }]);
	});
});

describe("comments with filesystem storage", () => {
	const directories: Array<string> = [];

	afterEach(async () => {
		await Promise.all(directories.splice(0).map((item) => rm(item, { recursive: true })));
	});

	test("are added, resolved, and removed", async () => {
		const root = await mkdtemp(path.join(tmpdir(), "cms-comments-"));
		directories.push(root);
		await Bun.write(path.join(root, "content/news/a/index.json"), JSON.stringify({ title: "A" }));
		const comments = create(createFilesystemStorage({ root }));

		(await comments.add({ target: a, text: "A", actor: jane })).unwrap();
		(await comments.add({ target: a, text: "B", actor: joe })).unwrap();
		const [first] = await comments.list(a);
		(await comments.resolve({ target: a, id: first!.id, actor: joe })).unwrap();
		expect((await comments.list(a)).filter(({ resolved }) => resolved != null)).toHaveLength(1);

		(await comments.remove({ target: a, id: first!.id, actor: jane })).unwrap();
		expect(await comments.list(a)).toHaveLength(1);
		(await comments.removeAll({ target: a, actor: jane })).unwrap();
		expect(await comments.list(a)).toEqual([]);
	});
});

test("comments can be about fields, in each language, and sections", () => {
	const section = { type: "hero", data: { image: "a" } };

	expect(
		getCommentFields(config.collections.pages, {
			sections: [{ id: "x", ...section }, section],
			translations: { de: { title: "Titel" } },
		}),
	).toEqual([
		{ path: "translations.de.title", labels: ["Title"], locale: "de" },
		{ path: "sections", labels: ["Sections"], locale: undefined },
		{ path: "sections.x", labels: ["Sections", "1. Hero"], locale: undefined },
		{ path: "sections.section-2", labels: ["Sections", "2. Hero"], locale: undefined },
	]);
});
