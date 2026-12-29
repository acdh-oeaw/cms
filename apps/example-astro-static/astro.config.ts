import { cms } from "@acdh-oeaw/cms/astro";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
	integrations: [
		react(),
		cms({
			config: "./src/cms/config.ts",
			server: "./src/cms/server.ts",
			brand: { name: "Static example", logo: "/logo.svg", icon: "/logo.svg" },
			/** Builds only have files, and need no adapter. The admin ui is part of `astro dev`. */
			static: true,
		}),
	],
	site: process.env.BASE_URL ?? "http://localhost:4321",
});
