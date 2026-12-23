import { readFile, readdir } from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

import type { NavigationItem } from "./admin/components/admin-navigation.tsx";

export interface Brand {
	/** Shown in the navigation, on the sign-in page, and in page titles. */
	name: string;
	/** The url of a square image, e.g. `/logo.svg`. */
	logo?: string;
	/** The url of the favicon. */
	icon?: string;
}

/** A page of the app itself, e.g. `/admin/analytics`. Pages below `/admin` are only shown to signed-in users. */
export interface NavigationLink {
	href: string;
	label: string;
	icon?: NavigationItem["icon"];
}

export interface CmsIntegrationOptions {
	/**
	 * The module which exports the content schema as `config`, relative to the project root. Imported by the admin ui in
	 * the browser too, so it must not import server-only code.
	 */
	config: string;
	/** The module which exports the result of `createCms()` as `cms`, relative to the project root. */
	server: string;
	brand?: Brand;
	/** Further links for the navigation of the admin ui. */
	navigation?: ReadonlyArray<NavigationLink>;
	/** Stylesheets for the admin ui, relative to the project root, e.g. to set `--palette-primary`. */
	styles?: ReadonlyArray<string>;
	/**
	 * Whether to add the middleware, which guards the admin ui, and provides `Astro.locals.content`. Disable it only to
	 * call `onRequest` from `@acdh-oeaw/cms/middleware` in the app's own middleware - without it, nothing is guarded.
	 */
	middleware?: boolean;
}

export { cacheKeyQueryParams } from "./cache-params.ts";

const packageName = "@acdh-oeaw/cms";

const routes = [
	["/admin", "admin/pages/dashboard.astro"],
	["/admin/login", "admin/pages/login.astro"],
	["/admin/media", "admin/pages/media-library.astro"],
	["/admin/media/[id]", "admin/pages/media-entry.astro"],
	["/admin/collections/[collection]", "admin/pages/collection.astro"],
	["/admin/collections/[collection]/new", "admin/pages/new-entry.astro"],
	["/admin/collections/[collection]/entries/[id]", "admin/pages/entry.astro"],
	["/admin/singletons/[singleton]", "admin/pages/singleton.astro"],
	["/api/cms/auth/login", "routes/login.js"],
	["/api/cms/auth/logout", "routes/logout.js"],
	["/api/cms/auth/callback", "routes/callback.js"],
	["/api/cms/collections/[collection]/entries/[id]", "routes/collection-entry.js"],
	["/api/cms/collections/[collection]/entries/[id]/draft", "routes/collection-draft.js"],
	["/api/cms/collections/[collection]/entries/[id]/publish", "routes/collection-publish.js"],
	["/api/cms/collections/[collection]/entries/[id]/review", "routes/collection-review.js"],
	["/api/cms/singletons/[singleton]/draft", "routes/singleton-draft.js"],
	["/api/cms/singletons/[singleton]/publish", "routes/singleton-publish.js"],
	["/api/cms/singletons/[singleton]/review", "routes/singleton-review.js"],
	["/api/cms/media", "routes/media.js"],
	["/api/cms/media/uploads", "routes/uploads.js"],
	["/api/cms/media/uploads/[token]", "routes/upload.js"],
	["/api/webhooks/[webhook]", "routes/webhook.js"],
	["/media/[id]/[file]", "routes/file.js"],
] as const;

/**
 * What the admin ui imports in the browser. Vite does not scan excluded packages for dependencies, and would otherwise
 * discover them one by one while the admin ui is used - and reload the page, with unsaved changes, every time.
 */
async function getClientDependencies(): Promise<Array<string>> {
	const directory = fileURLToPath(new URL("admin/components", import.meta.url));
	const files = (await readdir(directory, { recursive: true })).filter((file) =>
		file.endsWith(".js"),
	);
	const sources = await Promise.all(
		files.map((file) => readFile(path.join(directory, file), "utf-8")),
	);

	const names = sources.flatMap((source) =>
		Array.from(
			source.matchAll(/^(?:import|\} from) .*?"(?<name>[^".][^"]*)";$/gm),
			(match) => match.groups!.name!,
		),
	);

	/** React is taken care of by its integration. */
	return [...new Set([...names, "valibot"])]
		.filter((name) => !name.startsWith("virtual:") && !/^react(?:-dom)?(?:\/|$)/.test(name))
		.map((name) => `${packageName} > ${name}`);
}

/** Adds the admin ui at `/admin`, its api at `/api/cms`, and uploaded files at `/media`. */
export function cms(options: CmsIntegrationOptions): AstroIntegration {
	const { brand = { name: "CMS" }, navigation = [], styles = [], middleware = true } = options;

	return {
		name: packageName,
		hooks: {
			async "astro:config:setup"({ command, config, updateConfig, injectRoute, addMiddleware }) {
				if (!config.integrations.some((integration) => integration.name === "@astrojs/react")) {
					throw new Error(`${packageName} requires the "@astrojs/react" integration.`);
				}

				const resolve = (file: string): string =>
					JSON.stringify(fileURLToPath(new URL(file, config.root)));

				const modules = new Map([
					["virtual:acdh-cms/config", `export { config } from ${resolve(options.config)};`],
					["virtual:acdh-cms/server", `export { cms } from ${resolve(options.server)};`],
					[
						"virtual:acdh-cms/options",
						`export const brand = ${JSON.stringify(brand)};\nexport const navigation = ${JSON.stringify(navigation)};`,
					],
					["virtual:acdh-cms/styles", styles.map((file) => `import ${resolve(file)};`).join("\n")],
				]);

				for (const [pattern, file] of routes) {
					injectRoute({ pattern, entrypoint: new URL(file, import.meta.url), prerender: false });
				}

				if (middleware) {
					addMiddleware({ order: "pre", entrypoint: new URL("middleware.js", import.meta.url) });
				}

				updateConfig({
					vite: {
						define: { __ACDH_CMS_DEV__: JSON.stringify(command === "dev") },
						plugins: [
							{
								name: `${packageName}/virtual-modules`,
								resolveId(id) {
									return modules.has(id) ? `\0${id}` : undefined;
								},
								load(id) {
									return id.startsWith("\0") ? modules.get(id.slice(1)) : undefined;
								},
							},
						],
						/** The package imports virtual modules, which only vite can resolve - so it must neither be prebundled nor external. */
						optimizeDeps: {
							exclude: [packageName],
							include: command === "dev" ? await getClientDependencies() : [],
						},
						ssr: { noExternal: [packageName] },
						server: {
							watch: {
								/**
								 * Content is read from disk on every request, not imported, so changes need no reload - and saving in the
								 * admin ui would otherwise reload the editor with every save.
								 */
								ignored: ["content/**", ".cms/**"].map(
									(glob) => `${fileURLToPath(config.root)}${glob}`,
								),
							},
						},
					},
				});
			},

			"astro:config:done"({ config, injectTypes }) {
				const file = JSON.stringify(fileURLToPath(new URL(options.config, config.root)));

				injectTypes({
					filename: "types.d.ts",
					content: `declare module "virtual:acdh-cms/config" {
	export const config: import("${packageName}/schema").Config;
}

declare module "virtual:acdh-cms/server" {
	export const cms: import("${packageName}").Cms;
}

declare module "virtual:acdh-cms/options" {
	export const brand: import("${packageName}/astro").Brand;
	export const navigation: ReadonlyArray<import("${packageName}/astro").NavigationLink>;
}

declare module "virtual:acdh-cms/styles" {}

declare namespace App {
	interface Locals {
		/** Reads content for the current request, pinned to one revision, and tags the response with what it reads. */
		content: import("${packageName}").Reader<typeof import(${file}).config>;
		/** Only read for admin and cms api routes, and previews, so that public pages never depend on it. */
		session?: import("${packageName}").Session;
		/** Set when rendering a public page with drafts, see \`?preview\`. */
		preview?: import("${packageName}").Preview;
	}
}
`,
				});
			},
		},
	};
}
