import { defineConfig, devices } from "@playwright/test";

import { appEnv, appUrl, githubUrl, nuxtEnv, nuxtUrl, prerenderedDeployUrl } from "./server/env.ts";

const isCi = process.env.CI != null;

/**
 * Runs the example apps for next.js, and nuxt, and the prerendered one, as built for production, with a simulated github. Tests are not named `*.test.ts`, which
 * `bun test` would run too.
 */
export default defineConfig({
	testDir: "./tests",
	testMatch: "**/*.browser.ts",
	forbidOnly: isCi,
	retries: isCi ? 1 : 0,
	/** All tests share one server, and one repository. */
	workers: 1,
	reporter: isCi ? [["github"], ["html", { open: "never" }]] : "list",
	expect: { timeout: 10_000 },
	use: {
		...devices["Desktop Chrome"],
		baseURL: appUrl,
		locale: "en-GB",
		actionTimeout: 10_000,
		trace: "retain-on-failure",
	},
	webServer: [
		{ command: "bun ./server/github.ts", url: githubUrl, stdout: "pipe" },
		{
			/** Pages are rendered at build time, so the build needs the content too. */
			command: "bun run build && bun run start",
			cwd: "../apps/example-next",
			env: appEnv,
			url: `${appUrl}/admin/login`,
			timeout: 5 * 60 * 1000,
		},
		{
			command: "bun run build && bun run start",
			cwd: "../apps/example-nuxt",
			env: nuxtEnv,
			url: `${nuxtUrl}/admin/login`,
			timeout: 5 * 60 * 1000,
		},
		{
			command: "bun ./server/prerendered.ts",
			url: prerenderedDeployUrl,
			timeout: 5 * 60 * 1000,
		},
	],
});
