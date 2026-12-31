export default defineNuxtConfig({
	cms: {
		server: "~~/server/cms/server.ts",
		pageCache: true,
		admin: {
			config: "~~/shared/cms/config.ts",
			blockEditors: "~/cms/block-editors.ts",
			brand: { name: "Example CMS", logo: "/logo.svg", icon: "/logo.svg" },
			navigation: [{ href: "/admin/authors", label: "Authors", icon: "analytics" }],
			styles: ["~/styles/admin.css"],
		},
	},
	compatibilityDate: "2026-12-01",
	css: ["@ui-sdk/core/web.css", "~/styles/site.css"],
	future: { compatibilityVersion: 5 },
	modules: ["@acdh-oeaw/cms/nuxt", "@ui-sdk/vue"],
	nitro: { preset: "bun" },
	typescript: { tsConfig: { compilerOptions: { allowImportingTsExtensions: true } } },
});
