import { cacheKeyQueryParams, cms } from "@acdh-oeaw/cms/astro";
import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig, memoryCache } from "astro/config";

const day = 24 * 60 * 60;
const maxUploadSize = 20 * 1024 * 1024;

export default defineConfig({
	adapter: node({ mode: "standalone", bodySizeLimit: maxUploadSize }),
	cache: {
		provider: memoryCache({ query: { include: [...cacheKeyQueryParams] } }),
	},
	integrations: [
		react(),
		cms({
			config: "./src/cms/config.ts",
			server: "./src/cms/server.ts",
			brand: { name: "Example CMS", logo: "/logo.svg", icon: "/logo.svg" },
			styles: ["./src/styles/admin.css"],
		}),
	],
	output: "server",
	/**
	 * How long pages are cached. Publishing removes the pages which show the changed content right away, so this can be
	 * long: `maxAge` is a safety net, and `swr` keeps the site up while content cannot be loaded. Pages can deviate, see
	 * `src/pages/search.astro` and `src/pages/events.astro`.
	 */
	routeRules: {
		"/[...path]": { maxAge: day, swr: 7 * day },
	},
	site: process.env.BASE_URL ?? "http://localhost:4321",
});
