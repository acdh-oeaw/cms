import { fileURLToPath } from "node:url";

import { addServerHandler, addServerPlugin, defineNuxtModule, resolvePath } from "nuxt/kit";
import type { NuxtModule } from "nuxt/schema";

import { apiPaths } from "../api.ts";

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

		/** Not in development, where content can be edited on disk. */
		if (options.pageCache === true && !nuxt.options.dev) {
			addServerPlugin(getRuntimePath("page-cache-plugin.js"));
		}

		/** Content is read from disk on every request, so changes, e.g. by saving in the admin ui, need no reload. */
		nuxt.options.ignore.push("content/**", ".cms/**");
	},
});

export default cmsModule;
