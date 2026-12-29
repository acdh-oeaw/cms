import { createCms } from "@acdh-oeaw/cms";
import { createAllowAllAuthorizer } from "@acdh-oeaw/cms/auth";
import { createDevelopmentAuthProvider } from "@acdh-oeaw/cms/auth/development";
import { createFilesystemStorage } from "@acdh-oeaw/cms/storage/filesystem";

import { config } from "./config.ts";

/**
 * Content is edited in the admin ui of `astro dev`, and committed with git. The build reads it from disk, and never signs
 * in anyone.
 */
export const cms = createCms({
	config,
	baseUrl: process.env.BASE_URL ?? "http://localhost:4321",
	storage: createFilesystemStorage({ root: process.cwd() }),
	auth() {
		return {
			provider: createDevelopmentAuthProvider(),
			authorizer: createAllowAllAuthorizer(),
			secret: "development-only-session-secret-not-for-production",
		};
	},
});
