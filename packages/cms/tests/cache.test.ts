import { expect, test } from "bun:test";

import { getInvalidationTags, invalidateWithRepeat } from "../src/cache.ts";
import { createTestLogger } from "./helpers.ts";
import { collection, defineConfig, fields, singleton } from "../src/schema/index.ts";

const config = defineConfig({
	collections: {
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { title: fields.text({ label: "Title" }) },
		}),
	},
	singletons: {
		settings: singleton({ label: "Settings", path: "content/settings", fields: {} }),
	},
});

test("maps changed files to entry, collection, and singleton tags", () => {
	expect(
		getInvalidationTags(config, [
			"content/news/my-post/index.json",
			"content/news/other-post/image.jpg",
			"content/settings/index.json",
		]),
	).toEqual([
		"cms:collection:news",
		"cms:entry:news:my-post",
		"cms:entry:news:other-post",
		"cms:singleton:settings",
	]);
});

test("ignores files outside of collections and singletons", () => {
	expect(
		getInvalidationTags(config, ["src/pages/index.astro", "content/newsletter/index.json"]),
	).toEqual([]);
});

test("files directly in a collection directory only invalidate the collection", () => {
	expect(getInvalidationTags(config, ["content/news/readme.md"])).toEqual(["cms:collection:news"]);
});

test("warns when the second invalidation fails", async () => {
	const { logger, logs } = createTestLogger();
	const error = new Error("cache is down");
	let calls = 0;

	await invalidateWithRepeat({
		invalidate: () => (++calls === 1 ? Promise.resolve() : Promise.reject(error)),
		tags: ["a"],
		repeatAfter: 1,
		logger,
	});
	expect(logs).toEqual([]);

	await Bun.sleep(20);
	expect(logs).toEqual([
		{ level: "warn", message: "Invalidating cached pages a second time failed.", error },
	]);
});
