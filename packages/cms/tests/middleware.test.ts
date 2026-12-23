import { expect, test } from "bun:test";

import type { APIContext } from "astro";

import type { Cms } from "../src/cms.ts";
import { handleRequest } from "../src/middleware.ts";
import { createCache } from "./astro-cache.ts";

const session = { identity: { name: "A" }, role: "editor" };

/** Only what the middleware uses. */
const cms = {
	getAuth: () => {
		return { getSession: () => Promise.resolve(session) };
	},
	drafts: { list: () => Promise.resolve([]) },
	createReader: () => "reader",
	createTaggedReader: () => "tagged",
	createPreviewReader: () => "preview",
} as unknown as Cms;

/** Renders a page which is cached by a route rule - and whose component enables caching while the page is streamed. */
async function render(path: string, status = 200) {
	const cache = createCache({ maxAge: 60, swr: 60 });
	const url = new URL(path, "http://localhost:4321");
	const context = {
		cache,
		locals: {} as Record<string, unknown>,
		request: new Request(url),
		url,
	};

	const response = await handleRequest(cms, context as unknown as APIContext, () => {
		const body = new ReadableStream({
			async pull(controller) {
				await Promise.resolve();
				cache.set({ maxAge: 300, tags: ["component"] });
				controller.enqueue(new TextEncoder().encode("page"));
				controller.close();
			},
		});

		return Promise.resolve(new Response(body, { status }));
	});

	return { options: cache.options, content: context.locals.content, response };
}

test("applies what components set while the page is streamed", async () => {
	const { options, content, response } = await render("/news");

	expect(content).toBe("tagged");
	expect(options).toEqual({ maxAge: 300, swr: 60, tags: ["component"] });
	expect(await response.text()).toBe("page");
});

test.each([["/news?preview"], ["/admin"], ["/api/cms/media"]])(
	"never caches %s, even if the page enables caching",
	async (path) => {
		const { options, response } = await render(path);

		expect(options).toEqual({ tags: [] });
		expect(response.headers.get("x-robots-tag")).toBe("noindex");
		expect(await response.text()).toBe("page");
	},
);

test("never caches errors, but does cache pages which are not found", async () => {
	expect((await render("/news", 500)).options).toEqual({ tags: [] });
	expect((await render("/news", 404)).options.maxAge).toBe(300);
});
