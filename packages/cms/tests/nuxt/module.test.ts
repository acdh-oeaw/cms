import { afterAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import * as path from "node:path";

import { loadNuxt } from "nuxt/kit";
import type { Nuxt } from "nuxt/schema";

import cmsModule, { type CmsModuleOptions } from "../../src/nuxt/module.ts";

/** Within the package, since nuxt is resolved from there. */
const root = mkdtempSync(path.join(import.meta.dirname, "app-"));

/** Which nuxt picks the version of nitro by. */
function setDependencies(dependencies: Record<string, string>): void {
	writeFileSync(path.join(root, "package.json"), JSON.stringify({ dependencies }));
}

beforeEach(() => {
	setDependencies({ nitro: "3" });
});

afterAll(() => {
	rmSync(root, { force: true, recursive: true });
});

/** Only what is checked here, since the types of nitro do not resolve from this package. */
interface NitroOptions {
	virtual: Record<string, string>;
	replace: Record<string, string>;
	noExternals: Array<unknown>;
	plugins?: Array<string>;
}

/** Nuxt reads the files of pages, but this one is only compiled by the build. */
function provideAdminPage(_: unknown, nuxt: Nuxt): void {
	nuxt.vfs[path.join(import.meta.dirname, "../../src/nuxt/admin/admin-page.js")] =
		"export default {};";
}

async function load(options: Partial<CmsModuleOptions>, dev = false) {
	const nuxt = await loadNuxt({
		cwd: root,
		dev,
		overrides: { modules: [provideAdminPage, [cmsModule, options]], telemetry: false } as never,
	});

	const nitro = nuxt.options.nitro as unknown as NitroOptions;
	const result = {
		nitro,
		routes: nuxt.options.serverHandlers.flatMap(({ route }) => route ?? []),
		plugins: (nitro.plugins ?? []).filter((file) => file.includes("page-cache")),
	};

	await nuxt.close();

	return result;
}

test("allows the sign-in for local development in the development server only", async () => {
	const server = "~~/cms.ts";

	expect((await load({ server })).nitro.replace.__ACDH_CMS_DEV__).toBe("false");

	const { nitro } = await load({ server }, true);

	expect(nitro.replace.__ACDH_CMS_DEV__).toBe("true");
	/** It would not be replaced otherwise. */
	expect(nitro.noExternals).toContain("@acdh-oeaw/cms");
});

test("adds the routes of the cms, and its server module", async () => {
	const { nitro, routes } = await load({ server: "~~/cms.ts" });

	expect(routes).toEqual(expect.arrayContaining(["/api/cms/**", "/api/webhooks/**", "/media/**"]));
	expect(nitro.virtual["virtual:acdh-cms/server"]).toBe(
		`export { cms } from ${JSON.stringify(path.join(root, "cms.ts"))};`,
	);
});

test("only caches pages if enabled, and not in development", async () => {
	const server = "~~/cms.ts";

	expect((await load({ server })).plugins).toHaveLength(0);
	expect((await load({ server, pageCache: true })).plugins).toHaveLength(1);
	expect((await load({ server, pageCache: true }, true)).plugins).toHaveLength(0);
});

test("needs nitro 3", async () => {
	setDependencies({});

	await expect(load({ server: "~~/cms.ts" })).rejects.toThrow("requires nitro 3");
});

test("adds the admin ui if enabled", async () => {
	const server = "~~/cms.ts";

	expect((await load({ server })).routes).not.toContain("/api/cms/admin-page");

	const brand = { name: "Site" };
	const { nitro, routes } = await load({ server, admin: { config: "~~/config.ts", brand } });

	expect(routes).toContain("/api/cms/admin-page");
	expect(nitro.virtual["virtual:acdh-cms/options"]).toContain(JSON.stringify(brand));

	await expect(load({ server, admin: {} as never })).rejects.toThrow("cms.admin.config");
});
