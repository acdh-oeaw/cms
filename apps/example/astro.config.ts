import { cacheKeyQueryParams, cms } from "@acdh-oeaw/cms/astro";
import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig, memoryCache } from "astro/config";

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
	site: process.env.BASE_URL ?? "http://localhost:4321",
});
