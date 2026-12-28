import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { loadMediaEntry } from "../src/admin/pages.ts";
import { createApiHandler } from "../src/api.ts";
import type { Session } from "../src/auth/sessions.ts";
import type { Actor, Authorizer } from "../src/auth/types.ts";
import { createCms } from "../src/cms.ts";
import { createGitHubClient, createStaticTokenProvider } from "../src/github/client.ts";
import { createMediaCollection } from "../src/shared/media-collection.ts";
import type { RequestContext } from "../src/request.ts";
import { block, collection, defineConfig, fields, readOnly } from "../src/schema/index.ts";
import { createGitHubStorage } from "../src/storage/github/storage.ts";
import { RateLimitError } from "../src/storage/types.ts";
import { createFakeGitHub } from "./github/fake-github.ts";
import { createTestLogger, getRejection } from "./helpers.ts";

/** What requests which were not sent by the admin ui must not be able to do. */

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title" }),
				link: fields.url({ label: "Link" }),
				source: readOnly(fields.text({ label: "Source" })),
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						quote: block({
							label: "Quote",
							fields: {
								text: fields.text({ label: "Text" }),
								origin: readOnly(fields.text({ label: "Origin" })),
							},
						}),
					},
				}),
			},
		}),
	},
});

const origin = "https://example.org";
const identity = { provider: "test", id: "1", login: "con", name: "Con", email: "con@example.org" };
const contributor: Session = { role: "contributor", identity };
const editor: Actor = { role: "editor", identity };
const system: Actor = { role: "system", identity };

const photo = {
	alt: "",
	filename: "a.png",
	contentType: "image/png",
	size: 1,
	storage: "repo",
	key: "content/media/photo/a.png",
};
const news = {
	title: "A",
	link: "https://example.org",
	source: "import",
	sections: [{ id: "1", type: "quote", data: { text: "T", origin: "book" } }],
};

function setup(options: { authorizer?: Authorizer; branch?: string } = {}) {
	const { branch = "main" } = options;
	const github = createFakeGitHub({
		branch,
		files: {
			"content/media/photo/index.json": JSON.stringify(photo),
			"content/media/photo/a.png": "png",
			"content/news/a/index.json": JSON.stringify(news),
			"src/secret.ts": "secret",
		},
	});
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("t"),
		fetch: github.fetch,
	});
	const storage = createGitHubStorage({ client, branch });
	const { logger, logs } = createTestLogger();
	const cms = createCms({
		config,
		baseUrl: origin,
		storage,
		logger,
		auth: {
			provider: {
				id: "test",
				label: "Test",
				createAuthorizationUrl: () => Promise.reject(new Error("unused")),
				handleCallback: () => Promise.reject(new Error("unused")),
			},
			authorizer: options.authorizer ?? { authorize: () => Promise.resolve("contributor") },
			secret: "s".repeat(32),
		},
	});
	const handle = createApiHandler(cms);

	async function send(method: string, path: string, body?: unknown): Promise<Response> {
		const cookies = new Map<string, string>();
		const store: RequestContext["cookies"] = {
			get: (name) => cookies.get(name),
			set: (name, value) => void cookies.set(name, value),
			delete: (name) => void cookies.delete(name),
		};

		await cms.getAuth().setSession(store, { identity });

		const url = new URL(path, origin);

		return handle({
			request: new Request(url, {
				method,
				headers: { origin },
				body: body !== undefined ? JSON.stringify(body) : undefined,
			}),
			url,
			cookies: store,
			invalidate: () => Promise.resolve(),
		});
	}

	return { github, storage, cms, send, logs };
}

describe("ids which are not valid", () => {
	const ids = [
		"..%2F..%2F..%2F..%2Fmain",
		"..%2F..%2F..%2F..%2F..%2F..%2F..%2Fother-repo%2Fgit%2Frefs%2Fheads%2Fmain",
		"%2E%2E",
		"a%2Fb",
	];

	test.each(ids)("are not found, whatever is done with %s", async (id) => {
		const { github, send } = setup();
		/** Contributors are refused before the id is checked. */
		const editor = setup({ authorizer: { authorize: () => Promise.resolve("editor") } });
		const revision = github.ref("main")!;
		const path = `/api/cms/collections/news/entries/${id}`;

		const responses = [
			await send("PUT", `${path}/draft`, { data: news, revision }),
			await send("DELETE", `${path}/draft`, { revision }),
			await send("POST", `${path}/review`, { revision }),
			await send("DELETE", `${path}/review`, { revision }),
			await send("GET", `${path}/comments`),
			await send("POST", `${path}/comments`, { text: "Hi." }),
			await editor.send("POST", `${path}/review/approve`, { revision }),
			await editor.send("POST", `${path}/review/request-changes`, { revision, note: "No." }),
		];

		expect(responses.map(({ status }) => status)).toEqual(Array.from({ length: 8 }, () => 404));
		expect(github.ref("main")).toBe(revision);
		expect(
			[...github.requests, ...editor.github.requests].filter(
				(request) => !request.startsWith("GET "),
			),
		).toEqual([]);
	});

	test("the storage itself refuses refs, and revisions, which lead elsewhere", async () => {
		const { github, storage } = setup();

		expect(String(await getRejection(storage.deleteRef("cms/drafts/../../main")))).toContain(
			"not valid",
		);
		expect(String(await getRejection(storage.read("main", "content/news/a")))).toContain(
			"does not exist",
		);
		expect(github.requests).toEqual([]);
	});
});

describe("read-only fields", () => {
	const target = { kind: "collection", collection: "news", id: "a" } as const;

	test("cannot be changed, at any depth", async () => {
		const { cms, github } = setup();
		const revision = github.ref("main")!;
		const [section] = news.sections;

		const changes = {
			source: { ...news, source: "changed" },
			"sections.0.data.origin": {
				...news,
				sections: [{ ...section, data: { text: "T", origin: "changed" } }],
			},
		};

		for (const [path, data] of Object.entries(changes)) {
			// oxlint-disable-next-line no-await-in-loop
			for (const result of [
				// oxlint-disable-next-line no-await-in-loop
				await cms.drafts.save({ target, data, revision, actor: contributor }),
				// oxlint-disable-next-line no-await-in-loop
				await cms.drafts.publish({ target, data, revision, actor: editor }),
			]) {
				expect(result.isErr() && result.error).toMatchObject({
					issues: [{ path, reason: { code: "read-only" } }],
				});
			}
		}

		const { source: _, ...removed } = news;
		const result = await cms.drafts.save({
			target,
			data: removed,
			revision,
			actor: contributor,
		});
		expect(result.isErr()).toBe(true);
	});

	test("do not get in the way of other changes, also in a draft", async () => {
		const { cms, github } = setup();
		const [section] = news.sections;
		const data = {
			...news,
			title: "B",
			/** Moved, copied, and new. */
			sections: [
				{ id: "3", type: "quote", data: { text: "New", origin: "" } },
				{ ...section, id: "2" },
				section,
			],
		};
		const saved = (
			await cms.drafts.save({ target, data, revision: github.ref("main")!, actor: contributor })
		).unwrap();
		const again = (
			await cms.drafts.save({
				target,
				data: { ...data, title: "C" },
				revision: saved.revision,
				actor: contributor,
			})
		).unwrap();

		const published = await cms.drafts.publish({
			target,
			data: { ...data, title: "C" },
			revision: again.revision,
			actor: editor,
		});

		expect(published.isOk()).toBe(true);
	});

	test("start with their default in new entries, unless trusted code sets them", async () => {
		const { cms, github } = setup();
		const revision = github.ref("main")!;
		const created = { ...target, id: "new" };
		const save = (source: string, actor: Actor) =>
			cms.drafts.save({
				target: created,
				data: { ...news, sections: [], source },
				revision,
				actor,
			});

		expect((await save("changed", contributor)).isErr()).toBe(true);
		expect((await save("", contributor)).isOk()).toBe(true);
		expect(
			(
				await cms.drafts.save({
					target,
					data: { ...news, source: "changed" },
					revision,
					actor: system,
				})
			).isOk(),
		).toBe(true);
	});

	test("so the file of a media entry stays the same", async () => {
		const { cms, github } = setup();
		const photoTarget = { kind: "collection", collection: "media", id: "photo" } as const;
		const revision = github.ref("main")!;
		const data = { ...photo, key: "src/secret.ts", contentType: "text/csv" };

		expect(
			(await cms.drafts.save({ target: photoTarget, data, revision, actor: contributor })).isErr(),
		).toBe(true);

		/** Even if a draft has another one, e.g. from before this was checked. */
		(await cms.drafts.save({ target: photoTarget, data, revision, actor: system })).unwrap();
		const page = await loadMediaEntry(cms, contributor, { id: "photo" });

		expect(page.type === "ok" && page.props.details.fileUrl).toBe("/media/photo/a.png");
	});
});

test("only files of the media library are served from the repository", async () => {
	const { github, send } = setup();

	github.push("main", {
		"content/media/photo/index.json": JSON.stringify({ ...photo, key: "src/secret.ts" }),
	});

	expect((await send("GET", "/media/photo/secret.ts")).status).toBe(404);
});

test("requesting the same file again does not use up the rate limit", async () => {
	const { github, send } = setup();

	for (let index = 0; index < 10; index++) {
		// oxlint-disable-next-line no-await-in-loop
		const response = await send("GET", `/media/photo/a.png?bust=${String(index)}`);

		// oxlint-disable-next-line no-await-in-loop
		expect(await response.text()).toBe("png");
	}

	/** One for the media entry, and one for its file. */
	expect(github.requests.filter((request) => request.startsWith("GET /git/blobs/"))).toHaveLength(
		2,
	);
});

test("says when to try again if the session, or a file, cannot be checked because of rate limits", async () => {
	const error = new RateLimitError({ message: "Slow down.", retryAt: new Date() });
	const { cms, send } = setup({ authorizer: { authorize: () => Promise.reject(error) } });

	expect((await send("GET", "/api/cms/collections/news/entries/a/usages")).status).toBe(503);

	cms.storage.resolve = () => Promise.reject(error);
	expect((await send("GET", "/media/photo/a.png")).status).toBe(503);
});

test("urls only have schemes which are safe in links", async () => {
	const { cms, github } = setup();
	const publish = (link: string) =>
		cms.drafts.publish({
			target: { kind: "collection", collection: "news", id: "a" },
			data: { ...news, link },
			revision: github.ref("main")!,
			actor: editor,
		});

	for (const link of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,a"]) {
		// oxlint-disable-next-line no-await-in-loop
		const result = await publish(link);

		expect(result.isErr() && result.error).toMatchObject({
			issues: [{ path: "link", reason: { code: "url" } }],
		});
	}

	expect((await publish("mailto:a@example.org")).isOk()).toBe(true);
});

test("urls can be relative if the field allows it, but are as safe", () => {
	const { schema } = fields.url({ label: "Link", allowRelative: true });
	const isValid = (value: string) => v.safeParse(schema, value).success;

	for (const link of ["/about", "#contact", "https://example.org", "mailto:a@example.org"]) {
		expect(isValid(link)).toBe(true);
	}

	for (const link of ["javascript:alert(1)", "//evil.example", "about", ""]) {
		expect(isValid(link)).toBe(false);
	}

	expect(v.safeParse(fields.url({ label: "Link" }).schema, "/about").success).toBe(false);
});

test("content is published to the configured branch", async () => {
	const { cms, github } = setup({ branch: "content" });

	(
		await cms.drafts.publish({
			target: { kind: "collection", collection: "news", id: "a" },
			data: { ...news, title: "B" },
			revision: github.ref("content")!,
			actor: editor,
		})
	).unwrap();

	expect(github.file("content", "content/news/a/index.json")).toContain('"title": "B"');
	expect(github.ref("main")).toBeUndefined();
});

test("a draft which cannot be deleted does not fail publishing", async () => {
	const { cms, github, storage, logs } = setup();
	const target = { kind: "collection", collection: "news", id: "a" } as const;
	const data = { ...news, title: "B" };
	const { revision } = (
		await cms.drafts.save({ target, data, revision: github.ref("main")!, actor: editor })
	).unwrap();

	storage.deleteRef = () => Promise.reject(new Error("down"));

	const result = (await cms.drafts.publish({ target, data, revision, actor: editor })).unwrap();

	expect(result.draft).toEqual({ revision });
	expect(result.paths).toEqual(["content/news/a/index.json"]);
	expect(logs).toMatchObject([{ level: "error" }]);
});
