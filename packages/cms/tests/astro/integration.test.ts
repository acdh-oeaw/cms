import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { type CmsIntegrationOptions, cms } from "../../src/astro/integration.ts";
import { collectStaticFiles } from "../../src/static-files.ts";
import { getRejection } from "../helpers.ts";

const root = mkdtempSync(path.join(tmpdir(), "cms-integration-"));

afterEach(() => {
	collectStaticFiles(false);
	rmSync(root, { force: true, recursive: true });
});

interface SetupOptions {
	command?: "build" | "dev" | "preview";
	experimental?: Record<string, unknown>;
}

async function getRoutes(
	options: Partial<CmsIntegrationOptions> = {},
	{ command = "build", experimental = {} }: SetupOptions = {},
): Promise<Array<string>> {
	const patterns: Array<string> = [];
	const integration = cms({ config: "./config.ts", server: "./server.ts", ...options });

	/** Only what the hook uses. */
	await integration.hooks["astro:config:setup"]!({
		command,
		config: {
			experimental,
			integrations: [{ name: "@astrojs/react", hooks: {} }],
			root: pathToFileURL(`${root}/`),
			srcDir: pathToFileURL(`${root}/src/`),
		},
		updateConfig: (config: unknown) => config,
		injectRoute: ({ pattern }: { pattern: string }) => patterns.push(pattern),
		addMiddleware: () => undefined,
	} as never);

	return patterns;
}

async function getAdminRoutes(
	files: ReadonlyArray<string>,
	options: Partial<CmsIntegrationOptions> = {},
): Promise<Array<string>> {
	for (const file of files) {
		const target = path.join(root, "src/pages/admin", file);

		await mkdir(path.dirname(target), { recursive: true });
		await writeFile(target, "");
	}

	return (await getRoutes(options)).filter((pattern) => pattern.startsWith("/admin"));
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

test("adds no routes to builds of static sites", async () => {
	expect(await getRoutes({ static: true })).toEqual([]);
	expect(await getRoutes({ static: true }, { command: "preview" })).toEqual([]);
});

test.each(["incrementalBuild", "parallelPrerender"])(
	"refuses to build static sites with `%s`",
	async (name) => {
		expect(
			await getRejection(getRoutes({ static: true }, { experimental: { [name]: true } })),
		).toMatchObject({ message: expect.stringContaining(name) });
	},
);

test("refuses to build static sites which need a server", async () => {
	const integration = cms({ config: "./config.ts", server: "./server.ts", static: true });

	await integration.hooks["astro:config:setup"]!({
		command: "build",
		config: {
			experimental: {},
			integrations: [{ name: "@astrojs/react", hooks: {} }],
			root: pathToFileURL(`${root}/`),
			srcDir: pathToFileURL(`${root}/src/`),
		},
		updateConfig: (config: unknown) => config,
		injectRoute: () => undefined,
		addMiddleware: () => undefined,
	} as never);

	expect(() => integration.hooks["astro:config:done"]!({ buildOutput: "server" } as never)).toThrow(
		"the site needs a server",
	);
});
