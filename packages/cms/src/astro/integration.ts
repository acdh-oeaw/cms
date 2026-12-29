import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

import type { Brand, NavigationLink } from "../admin/shared/options.ts";
import { type StaticFiles, collectStaticFiles } from "../static-files.ts";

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
	 * An astro component which is rendered at the end of the `<head>` of all admin pages, relative to the project root,
	 * e.g. for astro's `<Font>` component.
	 */
	head?: string;
	/**
	 * Whether to add the middleware, which guards the pages of the admin ui, and provides `Astro.locals.content`. Disable
	 * it only to call `onRequest` from `@acdh-oeaw/cms/astro/middleware` in the app's own middleware.
	 */
	middleware?: boolean;
	/**
	 * Whether to add the pages of the admin ui, except for those which the app has itself, in `src/pages/admin/`. Disable
	 * it to build all of them with components of your own, which the api, and the middleware, still work with.
	 */
	pages?: boolean;
	/**
	 * For sites without a server, whose pages are all prerendered. Builds have no admin ui, and no api, and include the
	 * files, and resized images, which pages use. The development server still has all of it.
	 */
	static?: boolean;
}

export type { Brand, NavigationLink } from "../admin/shared/options.ts";
export { cacheKeyQueryParams } from "./cache-params.ts";

const packageName = "@acdh-oeaw/cms";

const pageRoutes = [
	["/admin", "pages/dashboard.astro"],
	["/admin/login", "pages/login.astro"],
	["/admin/media", "pages/media-library.astro"],
	["/admin/media/[id]", "pages/media-entry.astro"],
	["/admin/collections/[collection]", "pages/collection.astro"],
	["/admin/collections/[collection]/new", "pages/new-entry.astro"],
	["/admin/collections/[collection]/entries/[id]", "pages/entry.astro"],
	["/admin/singletons/[singleton]", "pages/singleton.astro"],
] as const;

/** Astro does not allow to define a route twice, so pages of the app replace those with the same pattern. */
function hasPage(srcDir: URL, pattern: string): boolean {
	return [`pages${pattern}.astro`, `pages${pattern}/index.astro`].some((file) =>
		existsSync(new URL(file, srcDir)),
	);
}

const apiRoutes = [
	["/api/cms/[...path]", "api-route.js"],
	["/api/webhooks/[...path]", "api-route.js"],
	["/media/[...path]", "api-route.js"],
] as const;

/**
 * What the admin ui imports in the browser. Vite does not scan excluded packages for dependencies, and would otherwise
 * discover them one by one while the admin ui is used - and reload the page, with unsaved changes, every time.
 */
async function getClientDependencies(directories: ReadonlyArray<string>): Promise<Array<string>> {
	const files = await Promise.all(
		directories.map(async (name) => {
			const directory = fileURLToPath(new URL(name, import.meta.url));

			return (await readdir(directory, { recursive: true }))
				.filter((file) => file.endsWith(".js"))
				.map((file) => path.join(directory, file));
		}),
	);
	const sources = await Promise.all(files.flat().map((file) => readFile(file, "utf-8")));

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
	const {
		brand = { name: "CMS" },
		navigation = [],
		styles = [],
		middleware = true,
		pages = true,
		static: isStaticSite = false,
	} = options;

	/** Set in builds of static sites. */
	let staticFiles: StaticFiles | undefined;

	return {
		name: packageName,
		hooks: {
			async "astro:config:setup"({ command, config, updateConfig, injectRoute, addMiddleware }) {
				if (
					pages &&
					!config.integrations.some((integration) => integration.name === "@astrojs/react")
				) {
					throw new Error(`${packageName} requires the "@astrojs/react" integration.`);
				}

				const hasServer = !isStaticSite || command === "dev";
				const isStaticBuild = isStaticSite && command === "build";

				if (isStaticBuild) {
					/** Both render pages where their files cannot be collected - or not at all, if they did not change. */
					for (const name of ["incrementalBuild", "parallelPrerender"] as const) {
						if (config.experimental[name]) {
							throw new Error(
								`${packageName} does not support \`experimental.${name}\` with the option \`static\`.`,
							);
						}
					}
				}

				const files = collectStaticFiles(isStaticBuild);
				staticFiles = isStaticBuild ? files : undefined;

				const resolve = (file: string): string =>
					JSON.stringify(fileURLToPath(new URL(file, config.root)));

				const modules = new Map([
					["virtual:acdh-cms/config", `export { config } from ${resolve(options.config)};`],
					["virtual:acdh-cms/server", `export { cms } from ${resolve(options.server)};`],
					[
						"virtual:acdh-cms/options",
						`export const brand = ${JSON.stringify(brand)};\nexport const navigation = ${JSON.stringify(navigation)};`,
					],
					[
						"virtual:acdh-cms/head",
						options.head != null
							? `export { default as Head } from ${resolve(options.head)};`
							: "export const Head = undefined;",
					],
					["virtual:acdh-cms/styles", styles.map((file) => `import ${resolve(file)};`).join("\n")],
				]);

				const defaultPages = pages
					? pageRoutes.filter(([pattern]) => !hasPage(config.srcDir, pattern))
					: [];

				for (const [pattern, file] of hasServer ? [...defaultPages, ...apiRoutes] : []) {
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
							include:
								command === "dev"
									? await getClientDependencies(
											pages ? ["../editor", "../admin/components"] : ["../editor"],
										)
									: [],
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

			"astro:config:done"({ config, buildOutput, injectTypes }) {
				if (staticFiles != null && buildOutput === "server") {
					throw new Error(
						`${packageName} is configured with the option \`static\`, but the site needs a server. Prerender all pages, and remove the adapter, or the option.`,
					);
				}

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

declare module "virtual:acdh-cms/head" {
	export const Head: ((props: Record<string, never>) => any) | undefined;
}

declare module "virtual:acdh-cms/styles" {}

declare namespace App {
	interface Locals {
		/** Reads content for the current request, pinned to one revision, and tags the response with what it reads. */
		content: import("${packageName}").Reader<typeof import(${file}).config>;
		/** Only read for admin and cms api routes, and previews, so that public pages never depend on it. */
		session?: import("${packageName}").Session;
		/** Set when rendering a public page with drafts, see \`?preview\`. */
		preview?: import("${packageName}/astro/middleware").Preview;
	}
}
`,
				});
			},

			/** Before the bundle which rendered the pages, and which the cms is part of, is removed. */
			async "astro:build:generated"({ dir, logger }) {
				if (staticFiles == null) {
					return;
				}

				/** Not needed otherwise, e.g. in development. */
				const { writeStaticFiles } = await import("./static-media.ts");

				await writeStaticFiles(staticFiles, fileURLToPath(dir));
				logger.info(`Added ${String(staticFiles.size)} media files.`);
			},
		},
	};
}
