import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import cms, { type CmsIntegrationOptions } from "../../src/astro/integration.ts";

const root = mkdtempSync(path.join(tmpdir(), "cms-integration-"));

afterEach(() => {
	rmSync(root, { force: true, recursive: true });
});

async function getAdminRoutes(
	files: ReadonlyArray<string>,
	options: Partial<CmsIntegrationOptions> = {},
): Promise<Array<string>> {
	for (const file of files) {
		const target = path.join(root, "src/pages/admin", file);

		await mkdir(path.dirname(target), { recursive: true });
		await writeFile(target, "");
	}

	const patterns: Array<string> = [];
	const integration = cms({ config: "./config.ts", server: "./server.ts", ...options });

	/** Only what the hook uses. */
	await integration.hooks["astro:config:setup"]!({
		command: "build",
		config: {
			integrations: [{ name: "@astrojs/react", hooks: {} }],
			root: pathToFileURL(`${root}/`),
			srcDir: pathToFileURL(`${root}/src/`),
		},
		updateConfig: (config: unknown) => config,
		injectRoute: ({ pattern }: { pattern: string }) => patterns.push(pattern),
		addMiddleware: () => undefined,
	} as never);

	return patterns.filter((pattern) => pattern.startsWith("/admin"));
}

test("leaves out default pages which the app has itself", async () => {
	expect(
		await getAdminRoutes(["index.astro", "media/[id].astro", "collections/news/index.astro"]),
	).toEqual([
		"/admin/login",
		"/admin/media",
		"/admin/collections/[collection]",
		"/admin/collections/[collection]/new",
		"/admin/collections/[collection]/entries/[id]",
		"/admin/singletons/[singleton]",
	]);
});

test("adds no default pages if they are disabled", async () => {
	expect(await getAdminRoutes([], { pages: false })).toEqual([]);
});
