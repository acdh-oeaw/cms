import { expect, test } from "bun:test";

import type { APIContext } from "astro";

import type { Cms } from "../../src/cms.ts";
import { handleRequest } from "../../src/astro/middleware.ts";
import { createCache } from "./fake-cache.ts";

const session = { identity: { name: "A" }, role: "editor" };

/** Only what the middleware uses. */
const cms = {
	config: { previewPath: "/preview" },
	getAuth: () => {
		return { getSession: () => Promise.resolve(session) };
	},
	drafts: { list: () => Promise.resolve([]) },
	createReader: (options?: unknown) => (options != null ? "tagged" : "untagged"),
	createPreviewReader: () => "preview",
} as unknown as Cms;

/** Renders a page which is cached by a route rule - and whose component enables caching while the page is streamed. */
async function render(path: string, { status = 200, setsCache = true } = {}) {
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
				if (setsCache) {
					cache.set({ maxAge: 300, tags: ["component"] });
				}

				controller.enqueue(new TextEncoder().encode("page"));
				controller.close();
			},
		});

		return Promise.resolve(new Response(body, { status }));
	});

	return {
		options: cache.options,
		content: context.locals.content,
		locals: context.locals,
		response,
	};
}

test("applies what components set while the page is streamed", async () => {
	const { options, content, response } = await render("/news");

	expect(content).toBe("tagged");
	expect(options).toEqual({ maxAge: 300, swr: 60, tags: ["component"] });
	expect(await response.text()).toBe("page");
});

test.each([["/news?preview"], ["/preview/news"], ["/admin"]])(
	"never caches %s, even if the page enables caching",
	async (path) => {
		const { options, response } = await render(path);

		expect(options).toEqual({ tags: [] });
		expect(response.headers.get("x-robots-tag")).toBe("noindex");
		expect(await response.text()).toBe("page");
	},
);

test("leaves the api, and uploaded files, to their handler", async () => {
	/** Neither buffered, nor tagged - and not cached, even if a route rule matches. */
	for (const path of ["/api/cms/media", "/api/webhooks/github", "/media/a/a.png"]) {
		// oxlint-disable-next-line no-await-in-loop
		const { content, options } = await render(path, { setsCache: false });

		expect(content).toBe("untagged");
		expect(options.maxAge).toBeUndefined();
	}
});

test("never caches errors, but does cache pages which are not found", async () => {
	expect((await render("/news", { status: 500 })).options).toEqual({ tags: [] });
	expect((await render("/news", { status: 404 })).options.maxAge).toBe(300);
});

test.each([
	["/news?preview&page=2", "/news?page=2"],
	["/preview/news?preview&page=2", "/news?page=2"],
	["/preview", "/"],
	["/preview//example.org", "/example.org"],
])("a preview at %s leads back to %s", async (path, exitUrl) => {
	const { content, locals } = await render(path);

	expect(content).toBe("preview");
	expect(locals.preview).toEqual({ drafts: 0, exitUrl });
});

test("only signed-in users can open the pages for previews", async () => {
	const url = new URL("http://localhost:4321/preview/news");
	const context = {
		cache: createCache({}),
		locals: {},
		request: new Request(url),
		url,
		redirect: (location: string) => new Response(null, { status: 302, headers: { location } }),
	};
	const signedOut = {
		...cms,
		getAuth: () => {
			return { getSession: () => Promise.resolve(undefined) };
		},
	} as unknown as Cms;

	const response = await handleRequest(signedOut, context as unknown as APIContext, () => {
		throw new Error("The page must not be rendered.");
	});

	expect(response.headers.get("location")).toBe("/admin/login?returnTo=%2Fpreview%2Fnews");
	expect((await render("/previews")).content).toBe("tagged");
});
