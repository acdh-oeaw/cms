import { beforeEach, expect, mock, test } from "bun:test";

import type { Cms } from "../../src/cms.ts";
import type { ContentSource } from "../../src/reader.ts";
import type { Config } from "../../src/schema/config.ts";

let isEnabled = false;
let sessionCookie: string | undefined;
let sessionChecks = 0;
const tags: Array<string> = [];

void mock.module("next/headers.js", () => {
	return {
		draftMode: () => Promise.resolve({ isEnabled }),
		cookies: () =>
			Promise.resolve({
				get: () => (sessionCookie != null ? { value: sessionCookie } : undefined),
			}),
	};
});

void mock.module("next/server.js", () => {
	return { connection: () => Promise.resolve() };
});

void mock.module("next/cache.js", () => {
	return {
		cacheTag: (...values: Array<string>) => tags.push(...values),
		revalidateTag: () => undefined,
	};
});

const { createGetContent, readContent } = await import("../../src/next/content.ts");

function createSource(title: string): ContentSource<Config> {
	return {
		entry: (collection: string, id: string) =>
			Promise.resolve(id === "missing" ? undefined : { collection, id, data: { title } }),
		list: (collection: string) => Promise.resolve([{ collection, id: "a", data: { title } }]),
		singleton: () => Promise.resolve({ title }),
	} as unknown as ContentSource<Config>;
}

/** Only what is used here. */
const cms = {
	config: { collections: {}, singletons: {}, locales: {} },
	getMediaUrl: () => "",
	drafts: { list: () => Promise.resolve([]) },
	createPreviewReader: () => createSource("Draft"),
	createReader({ onRead }: { onRead: (tags: Array<string>) => void }) {
		onRead(Array.from({ length: 200 }, (_, index) => `tag-${String(index)}`));

		return createSource("Published");
	},
	getAuth: () => {
		return {
			getSession(cookies: { get: (name: string) => string | undefined }) {
				sessionChecks += 1;

				return Promise.resolve(cookies.get("cms_session") === "valid" ? {} : undefined);
			},
		};
	},
} as unknown as Cms;

const getContent = createGetContent(cms, (query) => readContent(cms, query));

async function getTitle(): Promise<unknown> {
	const content = await getContent();

	return (await content.entry("news", "a"))?.data;
}

beforeEach(() => {
	isEnabled = false;
	sessionCookie = undefined;
	sessionChecks = 0;
	tags.length = 0;
});

test("returns published content without checking the session", async () => {
	sessionCookie = "valid";

	expect(await getTitle()).toEqual({ title: "Published" });
	expect(sessionChecks).toBe(0);
});

test("returns drafts in draft mode, for signed-in users only", async () => {
	isEnabled = true;

	expect(await getTitle()).toEqual({ title: "Published" });

	sessionCookie = "revoked";
	expect(await getTitle()).toEqual({ title: "Published" });

	sessionCookie = "valid";
	expect(await getTitle()).toEqual({ title: "Draft" });
});

test("reads everything through the cached function", async () => {
	const content = await getContent();

	expect(await content.list("news")).toHaveLength(1);
	expect(await content.singleton("home")).toEqual({ title: "Published" } as never);
	expect((await content.entries("news", ["b", "missing", "a"])).map(({ id }) => id)).toEqual([
		"b",
		"a",
	]);
});

test("tags what is read, also with more tags than next.js takes at once", async () => {
	await readContent(cms, { type: "list", name: "news" });

	expect(tags).toHaveLength(200);
});
