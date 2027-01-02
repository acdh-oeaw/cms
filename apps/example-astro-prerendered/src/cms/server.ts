import { type CmsEvent, createCms } from "@acdh-oeaw/cms";
import {
	type AuthOptions,
	createAllowAllAuthorizer,
	createAllowlistAuthorizer,
} from "@acdh-oeaw/cms/auth";
import { createDevelopmentAuthProvider } from "@acdh-oeaw/cms/auth/development";
import { createGitHubAuthProvider } from "@acdh-oeaw/cms/auth/github";
import { createGitHubStatusDeployments } from "@acdh-oeaw/cms/deployments/github";
import { createFilesystemStorage } from "@acdh-oeaw/cms/storage/filesystem";
import {
	createGitHubClient,
	createGitHubStorage,
	createStaticTokenProvider,
} from "@acdh-oeaw/cms/storage/github";

import { config } from "./config.ts";

/** Runs in the server, and in the build, which reads the published content with it. */

function env(name: string): string | undefined {
	const value = process.env[name];

	return value === "" ? undefined : value;
}

function requireEnv(name: string): string {
	const value = env(name);

	if (value == null) {
		throw new Error(`Missing environment variable ${name}.`);
	}

	return value;
}

const githubClient =
	env("CMS_STORAGE") === "github"
		? createGitHubClient({
				repository: requireEnv("CMS_GITHUB_REPOSITORY"),
				auth: createStaticTokenProvider(requireEnv("CMS_GITHUB_TOKEN")),
				baseUrl: env("CMS_GITHUB_API_URL"),
			})
		: undefined;

const storage =
	githubClient != null
		? createGitHubStorage({ client: githubClient })
		: createFilesystemStorage({ root: process.cwd() });

/** Tells editors when published changes are on the site, i.e. once it is built again. */
const deploymentStatus = env("CMS_GITHUB_DEPLOYMENT_STATUS");
const deployments =
	githubClient != null && deploymentStatus != null
		? createGitHubStatusDeployments({ client: githubClient, context: deploymentStatus })
		: undefined;

/** Called on first use, so the build does not need the secrets. */
function createAuth(): AuthOptions {
	const mode = env("CMS_AUTH") ?? (import.meta.env.DEV ? "development" : "github");

	if (mode === "development") {
		return {
			provider: createDevelopmentAuthProvider(),
			authorizer: createAllowAllAuthorizer(),
			secret: "development-only-session-secret-not-for-production",
		};
	}

	return {
		provider: createGitHubAuthProvider({
			clientId: requireEnv("CMS_GITHUB_CLIENT_ID"),
			clientSecret: requireEnv("CMS_GITHUB_CLIENT_SECRET"),
			baseUrl: env("CMS_GITHUB_URL"),
			apiUrl: env("CMS_GITHUB_API_URL"),
		}),
		authorizer: createAllowlistAuthorizer({
			editors: requireEnv("CMS_EDITORS").split(","),
			contributors: env("CMS_CONTRIBUTORS")?.split(","),
		}),
		secret: requireEnv("CMS_SESSION_SECRET"),
	};
}

/**
 * Asks for a new build when the published content has changed. Not needed if every push to the content repository starts
 * one, which also includes changes that are not made in the admin ui.
 */
async function deploy(event: CmsEvent): Promise<void> {
	const url = env("DEPLOY_HOOK_URL");

	if (url == null || (event.type !== "published" && event.type !== "deleted")) {
		return;
	}

	const response = await fetch(url, { method: "POST" });

	/** Errors are logged by the cms. */
	if (!response.ok) {
		throw new Error(`The deploy hook responded with status ${String(response.status)}.`);
	}
}

export const cms = createCms({
	config,
	baseUrl: env("BASE_URL") ?? "http://localhost:4321",
	storage,
	auth: createAuth,
	onEvent: deploy,
	deployments,
});
