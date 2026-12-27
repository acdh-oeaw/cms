export default defineNuxtConfig({
	compatibilityDate: "2026-12-01",
	/** Content is read from disk on every request, so changes, e.g. by saving in the admin ui, need no reload. */
	ignore: ["content/**", ".cms/**"],
	modules: ["@ui-sdk/vue"],
	nitro: { preset: "bun" },
	typescript: { tsConfig: { compilerOptions: { allowImportingTsExtensions: true } } },
});
