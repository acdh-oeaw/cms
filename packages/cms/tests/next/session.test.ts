import { expect, mock, test } from "bun:test";

import type { Cms } from "../../src/cms.ts";

let isPrerendering = false;

void mock.module("next/headers.js", () => {
	return {
		cookies: () => Promise.resolve({ get: () => ({ value: "cookie" }) }),
		draftMode: () => Promise.resolve({ isEnabled: false }),
	};
});

void mock.module("next/server.js", () => {
	return {
		connection: () => (isPrerendering ? new Promise(() => undefined) : Promise.resolve()),
	};
});

const { getSession } = await import("../../src/next/session.ts");

test("nothing is loaded when a page is only prerendered, although cookies are available", async () => {
	let checks = 0;
	const cms = {
		getAuth: () => ({
			getSession() {
				checks++;

				return Promise.resolve({ role: "editor" });
			},
		}),
	} as unknown as Pick<Cms, "getAuth">;

	expect(await getSession(cms)).toMatchObject({ role: "editor" });
	expect(checks).toBe(1);

	isPrerendering = true;
	const result = await Promise.race([getSession(cms), Bun.sleep(10).then(() => "waiting")]);
	expect(result).toBe("waiting" as never);
	expect(checks).toBe(1);
});
