import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";

import { defineConfig } from "../../src/schema/index.ts";
import type { GitHubStorage } from "../../src/storage/github/storage.ts";
import { createGitHubWebhook } from "../../src/webhooks/github.ts";
import { createTestLogger } from "../helpers.ts";

const secret = "s".repeat(32);

function send(body: string, headers: Record<string, string> = {}) {
	const invalidated: Array<string> = [];
	let changes = 0;

	const storage = {
		diff: () => Promise.reject(new Error("unknown revision")),
		publishedRef: "main",
		recordPush: () => Promise.resolve(),
	} as unknown as GitHubStorage;

	const response = createGitHubWebhook({ storage, secret }).handle({
		request: new Request("https://example.org/api/webhooks/github", {
			method: "POST",
			body,
			headers: {
				"content-length": String(body.length),
				"x-github-event": "push",
				"x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
				...headers,
			},
		}),
		config: defineConfig({ collections: {} }),
		invalidate(tags) {
			invalidated.push(...tags);

			return Promise.resolve();
		},
		onChange() {
			changes++;
		},
		logger: createTestLogger().logger,
	});

	return response.then(({ status }) => {
		return { status, invalidated, changes };
	});
}

const push = JSON.stringify({ ref: "refs/heads/main", before: "a", after: "b" });

test("invalidates pages for signed pushes only", async () => {
	expect(await send(push)).toEqual({ status: 200, invalidated: ["cms"], changes: 1 });

	const rejected = { invalidated: [], changes: 0 };

	expect(await send(push, { "x-hub-signature-256": "sha256=00" })).toEqual({
		status: 401,
		...rejected,
	});
	expect(await send(push, { "x-github-event": "ping" })).toEqual({ status: 204, ...rejected });
	expect(await send(push, { "content-length": String(6 * 1024 * 1024) })).toEqual({
		status: 413,
		...rejected,
	});
	expect(await send("{}")).toEqual({ status: 400, ...rejected });
});
