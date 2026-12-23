import { expect, test } from "bun:test";

import { Result } from "better-result";

import { createTaggedReader, limitMaxAge } from "../src/astro.ts";
import { collection, defineConfig, fields } from "../src/schema/index.ts";
import { createCache } from "./astro-cache.ts";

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

const storage = {
	name: "memory",
	resolve: () => Promise.resolve("r1"),
	read: () => Promise.resolve({ title: "A" }),
	list: () => Promise.resolve(["a"]),
	commit: () => Promise.resolve(Result.ok("r2")),
	readFile: () => Promise.resolve(undefined),
	listRefs: () => Promise.resolve([]),
	createRef: () => Promise.resolve(Result.ok(undefined)),
	deleteRef: () => Promise.resolve(),
	getMergeBase: () => Promise.resolve("r1"),
};

test("tags reads, without enabling caching", async () => {
	const cache = createCache();
	const reader = createTaggedReader({ config, storage, context: { cache } });

	await reader.entry("news", "a");
	await reader.list("news");

	expect(cache.options).toEqual({ tags: ["cms", "cms:entry:news:a", "cms:collection:news"] });
});

test("keeps how long the app caches a page, or that it does not", async () => {
	const cache = createCache({ maxAge: 60, swr: 10 });
	const reader = createTaggedReader({ config, storage, context: { cache } });

	await reader.entry("news", "a");
	expect(cache.options).toMatchObject({ maxAge: 60, swr: 10 });

	cache.set(false);
	await reader.entry("news", "a");
	expect(cache.options.maxAge).toBeUndefined();
});

test("limits the max age, including the time a page is served stale", () => {
	const day = 86_400;

	const cache = createCache({ maxAge: day, swr: 7 * day });
	limitMaxAge({ cache }, 600);
	expect(cache.options).toMatchObject({ maxAge: 600, swr: 0 });

	const short = createCache({ maxAge: 60, swr: 7 * day });
	limitMaxAge({ cache: short }, 600);
	expect(short.options).toMatchObject({ maxAge: 60, swr: 540 });

	const long = createCache({ maxAge: 60 });
	limitMaxAge({ cache: long }, 600, { swr: 600 });
	expect(long.options).toMatchObject({ maxAge: 60, swr: 0 });
});

test("applies the strictest limit, in any order", () => {
	const limits = [
		[600, {}],
		[60, { swr: 3600 }],
	] as const;

	for (const order of [limits, limits.toReversed()]) {
		const cache = createCache({ maxAge: 86_400, swr: 86_400 });

		for (const [seconds, options] of order) {
			limitMaxAge({ cache }, seconds, options);
		}

		expect(cache.options).toMatchObject({ maxAge: 60, swr: 540 });
	}
});

test("a limit never enables caching", () => {
	const cache = createCache();
	limitMaxAge({ cache }, 600);
	expect(cache.options).toEqual({ tags: [] });
});
