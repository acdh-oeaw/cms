import {
	type AssetStorage,
	type ContentStorage,
	type ContentWebhook,
	createCms,
} from "@acdh-oeaw/cms";
import { createRepositoryAssetStorage } from "@acdh-oeaw/cms/assets/repository";
import { createS3AssetStorage } from "@acdh-oeaw/cms/assets/s3";
import {
	type AuthOptions,
	createAllowAllAuthorizer,
	createAllowlistAuthorizer,
	createCachedAuthorizer,
	createGitHubRepositoryAuthorizer,
} from "@acdh-oeaw/cms/auth";
import { createDevelopmentAuthProvider } from "@acdh-oeaw/cms/auth/development";
import { createGitHubAuthProvider } from "@acdh-oeaw/cms/auth/github";
import { createGitHubActionsDeployments } from "@acdh-oeaw/cms/deployments/github";
import { extractText } from "@acdh-oeaw/cms/search";
import { createMemorySearchBackend } from "@acdh-oeaw/cms/search/memory";
import { createFilesystemStorage } from "@acdh-oeaw/cms/storage/filesystem";
import {
	createGitHubClient,
	createGitHubStorage,
	createStaticTokenProvider,
} from "@acdh-oeaw/cms/storage/github";
import { createGitHubWebhook } from "@acdh-oeaw/cms/webhooks/github";

import { config } from "../../shared/cms/config.ts";

/** Picks an implementation for each layer. A real app would usually only need the ones it deploys with. */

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

const githubStorage =
	githubClient != null ? createGitHubStorage({ client: githubClient }) : undefined;

const storage: ContentStorage = githubStorage ?? createFilesystemStorage({ root: process.cwd() });

/** Stays configured when uploads go to s3, so that files which were uploaded before are still served. */
const assetStorages: Array<AssetStorage> = [
	createRepositoryAssetStorage({
		storage,
		path: config.collections.media.path,
		commitMessage: config.commitMessage,
	}),
];

if (env("CMS_ASSETS") === "s3") {
	const bucket = requireEnv("CMS_S3_BUCKET");

	const client = new Bun.S3Client({
		endpoint: requireEnv("CMS_S3_ENDPOINT"),
		bucket,
		accessKeyId: requireEnv("CMS_S3_ACCESS_KEY_ID"),
		secretAccessKey: requireEnv("CMS_S3_SECRET_ACCESS_KEY"),
	});

	assetStorages.push(createS3AssetStorage({ client, bucket }));
}

function createAuth(): AuthOptions {
	const mode = env("CMS_AUTH") ?? (import.meta.dev ? "development" : "github");

	if (mode === "development") {
		return {
			provider: createDevelopmentAuthProvider(),
			authorizer: createAllowAllAuthorizer(),
			secret: "development-only-session-secret-not-for-production",
		};
	}

	const editors = env("CMS_EDITORS")?.split(",");
	const contributors = env("CMS_CONTRIBUTORS")?.split(",");

	if (editors == null && contributors == null && githubClient == null) {
		throw new Error(
			"Signing in with github requires CMS_EDITORS or CMS_CONTRIBUTORS, or `github` storage.",
		);
	}

	return {
		provider: createGitHubAuthProvider({
			clientId: requireEnv("CMS_GITHUB_CLIENT_ID"),
			clientSecret: requireEnv("CMS_GITHUB_CLIENT_SECRET"),
			baseUrl: env("CMS_GITHUB_URL"),
			apiUrl: env("CMS_GITHUB_API_URL"),
		}),
		authorizer:
			editors != null || contributors != null || githubClient == null
				? createAllowlistAuthorizer({ editors, contributors })
				: createCachedAuthorizer(createGitHubRepositoryAuthorizer(githubClient), {
						ttl: 5 * 60 * 1000,
					}),
		secret: requireEnv("CMS_SESSION_SECRET"),
	};
}

/** Only for sites which are prerendered, and deployed again after publishing. */
const deploymentWorkflow = env("CMS_GITHUB_DEPLOYMENT_WORKFLOW");
const deployments =
	githubClient != null && deploymentWorkflow != null
		? createGitHubActionsDeployments({ client: githubClient, workflow: deploymentWorkflow })
		: undefined;

const webhookSecret = env("CMS_GITHUB_WEBHOOK_SECRET");
const webhooks: Record<string, ContentWebhook> =
	githubStorage != null && webhookSecret != null
		? { github: createGitHubWebhook({ storage: githubStorage, secret: webhookSecret }) }
		: {};

export const cms = createCms({
	config,
	baseUrl: env("BASE_URL") ?? "http://localhost:3000",
	storage,
	assets: { storages: assetStorages, uploadTo: env("CMS_ASSETS") ?? "repo" },
	auth: createAuth,
	search: {
		backend: createMemorySearchBackend(),
		async loadDocuments(reader) {
			const news = await reader.list("news");

			return news.map(({ id, data }) => {
				return {
					id: `news:${id}`,
					type: "news",
					title: data.title,
					text: extractText(config.collections.news.fields, { ...data, title: undefined }),
					url: `/news/${id}`,
				};
			});
		},
	},
	webhooks,
	deployments,
});
