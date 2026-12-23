import { expect, test } from "bun:test";

import { NextRequest } from "next/server.js";

import type { Cms } from "../../src/cms.ts";
import { createProxy } from "../../src/next/proxy.ts";

let sessionChecks = 0;

/** Only what the proxy uses. */
const cms = {
	getAuth: () => {
		return {
			getSession(cookies: { get: (name: string) => string | undefined }) {
				sessionChecks += 1;

				return Promise.resolve(cookies.get("cms_session") === "valid" ? {} : undefined);
			},
		};
	},
} as unknown as Cms;

const proxy = createProxy(cms);

async function request(path: string, cookie = "") {
	const response = await proxy(
		new NextRequest(`http://localhost:3000${path}`, { headers: { cookie } }),
	);
	const location = response.headers.get("location");

	return {
		continues: response.headers.get("x-middleware-next") === "1",
		location: location != null ? location.replace("http://localhost:3000", "") : undefined,
		endsDraftMode: /__prerender_bypass=;/.test(response.headers.get("set-cookie") ?? ""),
	};
}

test("does not check the session for public pages", async () => {
	sessionChecks = 0;

	expect(await request("/about", "cms_session=valid")).toMatchObject({ continues: true });
	expect(await request("/administration")).toMatchObject({ continues: true });
	expect(sessionChecks).toBe(0);
});

test("redirects to the sign-in page, and back", async () => {
	expect((await request("/admin/collections/news?a=b")).location).toBe(
		"/admin/login?returnTo=%2Fadmin%2Fcollections%2Fnews%3Fa%3Db",
	);
	expect(await request("/admin/login")).toMatchObject({ continues: true });
	expect(await request("/admin", "cms_session=valid")).toMatchObject({ continues: true });
});

test("starts draft mode for signed-in users only", async () => {
	expect((await request("/about?a=b&preview", "cms_session=valid")).location).toBe(
		"/api/cms/preview?returnTo=%2Fabout%3Fa%3Db",
	);
	expect((await request("/about?preview")).location).toStartWith("/admin/login?returnTo=");
});

test("ends draft mode without a valid session", async () => {
	const draftMode = "__prerender_bypass=secret";

	expect(await request("/about", `${draftMode}; cms_session=valid`)).toMatchObject({
		continues: true,
	});
	expect(await request("/about?a=b", `${draftMode}; cms_session=revoked`)).toEqual({
		continues: false,
		location: "/about?a=b",
		endsDraftMode: true,
	});
	expect(await request("/about", draftMode)).toMatchObject({
		continues: false,
		endsDraftMode: true,
	});
});
