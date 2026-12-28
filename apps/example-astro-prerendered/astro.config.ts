import { cms } from "@acdh-oeaw/cms/astro";
import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

const maxUploadSize = 20 * 1024 * 1024;

export default defineConfig({
	/** Renders the admin ui, previews, and images. */
	adapter: node({ mode: "standalone", bodySizeLimit: maxUploadSize }),
	integrations: [
		react(),
		cms({
			config: "./src/cms/config.ts",
			server: "./src/cms/server.ts",
			brand: { name: "Prerendered example", logo: "/logo.svg", icon: "/logo.svg" },
		}),
	],
	/** All pages are prerendered, except for those with `prerender = false`, and the ones of the cms. */
	output: "static",
	site: process.env.BASE_URL ?? "http://localhost:4321",
});
