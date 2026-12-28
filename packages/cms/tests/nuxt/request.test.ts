import { expect, test } from "bun:test";

import { createApp, defineEventHandler, toWebHandler } from "h3";

import type { Cms } from "../../src/cms.ts";
import { guard } from "../../src/nuxt/guard.ts";
import { createGetContent } from "../../src/nuxt/request.ts";

let sessionChecks = 0;

/** Only what is used here. */
const cms = {
	config: { previewPath: "/preview" },
	drafts: { list: () => Promise.resolve([]) },
	createPreviewReader: () => "drafts",
	createReader({ onRead }: { onRead: (tags: Array<string>) => void }) {
		onRead(["cms", "cms:collection:news"]);
		onRead(["cms:entry:news:hello"]);

		return "published";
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

const getContent = createGetContent(cms);

const handlePage = toWebHandler(
	createApp()
		.use(defineEventHandler((event) => guard(cms, event)))
		.use(defineEventHandler(() => "page")),
);
const handleApi = toWebHandler(createApp().use(defineEventHandler((event) => getContent(event))));

function request(path: string, cookie = ""): Request {
	return new Request(`http://localhost:3000${path}`, { headers: { cookie } });
}

async function getPage(path: string, cookie?: string) {
	const { status, headers } = await handlePage(request(path, cookie));

	return {
		status,
		location: headers.get("location"),
		isPrivate: headers.get("cache-control") === "private, no-store",
	};
}

test("does not check the session for public pages, and the api", async () => {
	sessionChecks = 0;

	const response = { status: 200, location: null, isPrivate: false };

	expect(await getPage("/about")).toEqual(response);
	expect(await getPage("/administration")).toEqual(response);
	expect(await getPage("/api/content/news?preview")).toEqual(response);
	expect(await getPage("/media/id/file.png")).toEqual(response);
	expect(sessionChecks).toBe(0);
});

test("redirects to the sign-in page, and back", async () => {
	expect(await getPage("/admin/collections/news?a=b")).toEqual({
		status: 302,
		location: "/admin/login?returnTo=%2Fadmin%2Fcollections%2Fnews%3Fa%3Db",
		isPrivate: true,
	});
	expect(await getPage("/about?preview")).toMatchObject({
		status: 302,
		location: "/admin/login?returnTo=%2Fabout%3Fpreview",
	});
	expect(await getPage("/preview/about")).toMatchObject({ status: 302 });
});

test("shows the admin ui, and previews, to signed-in users", async () => {
	const response = { status: 200, location: null, isPrivate: true };

	expect(await getPage("/admin/login")).toEqual(response);
	expect(await getPage("/admin", "cms_session=valid")).toEqual(response);
	expect(await getPage("/about?preview", "cms_session=valid")).toEqual(response);
});

test("reads drafts in previews, for signed-in users only", async () => {
	expect((await handleApi(request("/api/content/news?preview"))).status).toBe(401);

	const response = await handleApi(request("/api/content/news?preview", "cms_session=valid"));

	expect(await response.text()).toBe("drafts");
	expect(response.headers.get("cache-control")).toBe("private, no-store");
	expect(response.headers.has("cache-tag")).toBe(false);
});

test("tags responses with what was read", async () => {
	const response = await handleApi(request("/api/content/news", "cms_session=valid"));

	expect(await response.text()).toBe("published");
	expect(response.headers.get("cache-tag")?.split(/, */)).toEqual([
		"cms",
		"cms:collection:news",
		"cms:entry:news:hello",
	]);
});
