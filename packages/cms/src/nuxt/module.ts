import { fileURLToPath } from "node:url";

import {
	addRouteMiddleware,
	addServerHandler,
	addServerPlugin,
	addVitePlugin,
	defineNuxtModule,
	extendPages,
	resolvePath,
} from "nuxt/kit";
import type { Nuxt, NuxtModule } from "nuxt/schema";

import type { Brand, NavigationLink } from "../admin/shared/options.ts";
import { apiPaths } from "../api.ts";
import { getClientDependencies } from "../client-dependencies.ts";
import { getSiteStyles } from "./site-styles.ts";

export type { Brand, NavigationLink } from "../admin/shared/options.ts";

export interface CmsAdminOptions {
	/**
	 * The module which exports the content schema as `config`, e.g. `~~/shared/cms/config.ts`. Imported by the admin ui in
	 * the browser too, so it must not import server-only code.
	 */
	config: string;
	/**
	 * The module which exports components for custom blocks, and sections, as `blockEditors`, by name, e.g.
	 * `~/cms/block-editors.ts`.
	 */
	blockEditors?: string;
	brand?: Brand;
	/** Further links for the navigation of the admin ui. */
	navigation?: ReadonlyArray<NavigationLink>;
	/** Stylesheets for the admin ui, e.g. to set `--palette-primary`. */
	styles?: ReadonlyArray<string>;
}

export interface CmsModuleOptions {
	/** The module which exports the result of `createCms()` as `cms`, e.g. `~~/server/cms/server.ts`. */
	server: string;
	/**
	 * Whether to keep rendered pages in memory, until the content they show changes. Pages are only kept if they tell what
	 * they show, with `collectCacheTags()`.
	 *
	 * Every instance of the server has a cache of its own, and only knows about changes it handles itself. So do not enable
	 * it with more than one, or on platforms which start instances on demand.
	 */
	pageCache?: boolean;
	/** Adds the pages of the admin ui, except for those which the app has itself, in `app/pages/admin/`. */
	admin?: CmsAdminOptions;
}

/** Only what is used here: nuxt gets these types from nitro, which does not resolve from this package. */
interface NitroOptions {
	virtual?: Record<string, string | (() => string | Promise<string>)>;
	replace?: Record<string, unknown>;
	noExternals?: Array<RegExp | string> | true;
}

const packageName = "@acdh-oeaw/cms";

function getRuntimePath(file: string): string {
	return fileURLToPath(new URL(`runtime/${file}`, import.meta.url));
}

/** Adds the pages of the admin ui, and what they need: their data, styles, and the config of the app. */
async function addAdminPages(options: CmsAdminOptions, nuxt: Nuxt): Promise<void> {
	const { brand = { name: "CMS" }, navigation = [], styles = [] } = options;

	if ((options.config as string | undefined) == null) {
		throw new Error(`${packageName} requires the option \`cms.admin.config\` in the nuxt config.`);
	}

	const config = await resolvePath(options.config);
	const blockEditors =
		options.blockEditors != null ? await resolvePath(options.blockEditors) : undefined;
	const stylesheets = await Promise.all(styles.map((file) => resolvePath(file)));

	const modules = new Map([
		["virtual:acdh-cms/config", `export { config } from ${JSON.stringify(config)};`],
		[
			"virtual:acdh-cms/block-editors",
			blockEditors != null
				? `export { blockEditors } from ${JSON.stringify(blockEditors)};`
				: "export const blockEditors = {};",
		],
		[
			"virtual:acdh-cms/styles",
			[
				...stylesheets.map(
					(file, index) =>
						`import styles${String(index)} from ${JSON.stringify(`${file}?inline`)};`,
				),
				`export const styles = [${stylesheets.map((_, index) => `styles${String(index)}`).join(", ")}];`,
			].join("\n"),
		],
	]);

	addVitePlugin({
		name: `${packageName}/virtual-modules`,
		resolveId(id) {
			return modules.has(id) ? `\0${id}` : undefined;
		},
		load(id) {
			return id.startsWith("\0") ? modules.get(id.slice(1)) : undefined;
		},
	});

	let siteStyles: Array<string> = [];

	nuxt.hook("build:manifest", (manifest) => {
		siteStyles = getSiteStyles(manifest);
	});

	const nitro = nuxt.options.nitro as NitroOptions;

	nitro.virtual = {
		...nitro.virtual,
		/** Only known once the site is built, which is before the server. */
		"virtual:acdh-cms/site-styles": () =>
			`export const siteStyles = ${JSON.stringify(nuxt.options.dev ? undefined : siteStyles)};`,
		"virtual:acdh-cms/options": `export const brand = ${JSON.stringify(brand)};\nexport const navigation = ${JSON.stringify(navigation)};`,
	};

	/** The package imports virtual modules, which only vite can resolve - so it must neither be prebundled nor external. */
	nuxt.options.build.transpile.push(packageName);

	if (nuxt.options.dev) {
		const { optimizeDeps } = nuxt.options.vite;

		nuxt.options.vite.optimizeDeps = {
			...optimizeDeps,
			exclude: [...(optimizeDeps?.exclude ?? []), packageName],
			include: [
				...(optimizeDeps?.include ?? []),
				...(await getClientDependencies(["editor", "nuxt/admin"])),
			],
		};
	}

	const middleware = "acdh-cms-admin";

	addRouteMiddleware({ name: middleware, path: getRuntimePath("admin-middleware.js") });

	/** The urls have no prefix for the language of the site, with `@nuxtjs/i18n`. */
	const meta = { layout: false, i18n: false } as const;

	extendPages((pages) => {
		/** Pages of the app itself can use `AdminLayout`, and take precedence. */
		for (const page of pages) {
			if (page.path === "/admin" || page.path.startsWith("/admin/")) {
				page.meta = { ...meta, ...page.meta, middleware: [middleware] };
			}
		}

		pages.push({
			name: "acdh-cms-admin",
			path: "/admin/:path(.*)*",
			file: fileURLToPath(new URL("admin/admin-page.js", import.meta.url)),
			meta: { ...meta, middleware: [middleware] },
		});
	});

	for (const name of ["admin-navigation", "admin-page"]) {
		addServerHandler({
			route: `/api/cms/${name}`,
			method: "get",
			handler: getRuntimePath(`${name}.js`),
			lazy: true,
		});
	}

	addServerPlugin(getRuntimePath("admin-styles.js"));
}

/** Adds the api at `/api/cms`, and uploaded files at `/media`, and guards `/admin`, and previews. */
const cmsModule: NuxtModule<CmsModuleOptions> = defineNuxtModule<CmsModuleOptions>({
	meta: { name: packageName, configKey: "cms", compatibility: { nuxt: "^4.7.0" } },
	async setup(options, nuxt) {
		/** Not typed as optional, but nothing checks the types of the config before it runs. */
		if ((options.server as string | undefined) == null) {
			throw new Error(`${packageName} requires the option \`cms.server\` in the nuxt config.`);
		}

		if ((nuxt.options as { _nitroMajor?: number })._nitroMajor === 2) {
			throw new Error(
				`${packageName} requires nitro 3. Add \`nitro\` to the dependencies of the app.`,
			);
		}

		const server = await resolvePath(options.server);
		const nitro = nuxt.options.nitro as NitroOptions;

		nitro.virtual = {
			...nitro.virtual,
			"virtual:acdh-cms/server": `export { cms } from ${JSON.stringify(server)};`,
		};

		/**
		 * Allows the sign-in for local development, in `nuxt dev` only. Nitro only replaces this in code which it bundles, so
		 * the package must not be external - which it could not be anyway, because it imports the virtual module.
		 */
		nitro.replace = {
			...nitro.replace,
			__ACDH_CMS_DEV__: JSON.stringify(nuxt.options.dev),
		};

		if (nitro.noExternals !== true) {
			nitro.noExternals = [...(nitro.noExternals ?? []), packageName];
		}

		/**
		 * The messages for validations are registered with valibot, and would be missing if the config of the app used another
		 * copy of it.
		 */
		nuxt.options.vite.resolve = {
			...nuxt.options.vite.resolve,
			dedupe: [...(nuxt.options.vite.resolve?.dedupe ?? []), "valibot"],
		};

		for (const path of apiPaths) {
			addServerHandler({
				route: `${path}/**`,
				handler: getRuntimePath("route-handler.js"),
				lazy: true,
			});
		}

		addServerHandler({ middleware: true, handler: getRuntimePath("middleware.js") });

		if (options.admin != null) {
			await addAdminPages(options.admin, nuxt);
		}

		/** Not in development, where content can be edited on disk. */
		if (options.pageCache === true && !nuxt.options.dev) {
			addServerPlugin(getRuntimePath("page-cache-plugin.js"));
		}

		/** Content is read from disk on every request, so changes, e.g. by saving in the admin ui, need no reload. */
		nuxt.options.ignore.push("content/**", ".cms/**");
	},
});

export default cmsModule;
