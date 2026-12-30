export default defineNuxtConfig({
	cms: { server: "~~/server/cms/server.ts", pageCache: true },
	compatibilityDate: "2026-12-01",
	future: { compatibilityVersion: 5 },
	modules: ["@acdh-oeaw/cms/nuxt", "@ui-sdk/vue"],
	nitro: { preset: "bun" },
	typescript: { tsConfig: { compilerOptions: { allowImportingTsExtensions: true } } },
});
