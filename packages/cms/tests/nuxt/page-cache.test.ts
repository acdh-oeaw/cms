import { expect, test } from "bun:test";

import { type H3Event, createApp, defineEventHandler, setResponseHeader, toWebHandler } from "h3";

import { collectCacheTags } from "../../src/nuxt/cache.ts";
import { cachePage, getCachedPage, invalidateTags } from "../../src/nuxt/runtime/page-cache.ts";

/** Renders a page like nitro does, and returns whether it came from the cache. */
async function visit(
	path: string,
	options: {
		headers?: HeadersInit;
		statusCode?: number;
		render?: (event: H3Event) => Promise<void> | void;
	} = {},
): Promise<boolean> {
	const { headers = { "cache-tag": "cms, cms:entry:news:a" }, statusCode, render } = options;

	const handle = toWebHandler(
		createApp().use(
			defineEventHandler(async (event) => {
				if (getCachedPage(event) != null) {
					return "cached";
				}

				collectCacheTags(event, new Headers(headers));
				await render?.(event);
				cachePage(event, { body: "", statusCode });

				return "rendered";
			}),
		),
	);

	return (await (await handle(new Request(`http://localhost${path}`))).text()) === "cached";
}

test("keeps pages until what they show changes", async () => {
	expect(await visit("/a")).toBe(false);
	expect(await visit("/a")).toBe(true);

	await invalidateTags(["cms:entry:news:b"]);
	expect(await visit("/a")).toBe(true);

	await invalidateTags(["cms:entry:news:a"]);
	expect(await visit("/a")).toBe(false);
});

test("does not keep drafts, private pages, errors, and pages with a query", async () => {
	const pages: Array<Parameters<typeof visit>> = [
		["/drafts", { headers: { "cache-tag": "cms", "cache-control": "private, no-store" } }],
		[
			"/private",
			{
				render(event) {
					setResponseHeader(event, "cache-control", "private, no-store");
				},
			},
		],
		["/error", { statusCode: 404 }],
		["/search?q=a", {}],
	];

	for (const page of pages) {
		expect(await visit(...page)).toBe(false);
		expect(await visit(...page)).toBe(false);
	}
});

test("does not keep pages which were rendered during a change", async () => {
	await visit("/during", { render: () => invalidateTags(["cms:entry:news:other"]) });

	expect(await visit("/during")).toBe(false);
	expect(await visit("/during")).toBe(true);
});
