import {
	type AssetStorage,
	type ContentStorage,
	type ContentWebhook,
	createCms,
	publishedRef,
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
import { createSingleton } from "@acdh-oeaw/cms/next";
import { createSearchIndex, extractText } from "@acdh-oeaw/cms/search";
import { createMemorySearchBackend } from "@acdh-oeaw/cms/search/memory";
import { createFilesystemStorage } from "@acdh-oeaw/cms/storage/filesystem";
import {
	createGitHubClient,
	createGitHubStorage,
	createStaticTokenProvider,
} from "@acdh-oeaw/cms/storage/github";
import { createGitHubWebhook } from "@acdh-oeaw/cms/webhooks/github";

import { getLocalizedPath, localeNames } from "../i18n/locales.ts";
import { config } from "./config.ts";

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

function create() {
	const githubClient =
		env("CMS_STORAGE") === "github"
			? createGitHubClient({
					repository: requireEnv("CMS_GITHUB_REPOSITORY"),
					auth: createStaticTokenProvider(requireEnv("CMS_GITHUB_TOKEN")),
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
		const mode =
			env("CMS_AUTH") ?? (process.env.NODE_ENV === "development" ? "development" : "github");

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
				clientId: requireEnv("CMS_GITHUB_OAUTH_CLIENT_ID"),
				clientSecret: requireEnv("CMS_GITHUB_OAUTH_CLIENT_SECRET"),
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

	const search = createSearchIndex({
		backend: createMemorySearchBackend(),
		async getRevision() {
			const revision = await storage.resolve(publishedRef);

			if (revision == null) {
				throw new Error(`Ref "${publishedRef}" does not exist.`);
			}

			return revision;
		},
		async loadDocuments() {
			const reader = cms.createReader();

			/** One document per language, which only has the entries translated to it. */
			const documents = await Promise.all(
				localeNames.map(async (locale) => {
					const news = await reader.withLocale(locale).list("news");

					return news.map(({ id, data }) => {
						return {
							id: `${locale}:news:${id}`,
							type: "news",
							locale,
							title: data.title,
							text: extractText(config.collections.news.translatedFields, {
								...data,
								title: undefined,
							}),
							url: getLocalizedPath(locale, `/news/${id}`),
						};
					});
				}),
			);

			return documents.flat();
		},
	});

	const webhookSecret = env("CMS_GITHUB_WEBHOOK_SECRET");
	const webhooks: Record<string, ContentWebhook> =
		githubStorage != null && webhookSecret != null
			? { github: createGitHubWebhook({ storage: githubStorage, secret: webhookSecret }) }
			: {};

	const cms = createCms({
		config,
		baseUrl: env("BASE_URL") ?? "http://localhost:3000",
		storage,
		assets: { storages: assetStorages, uploadTo: env("CMS_ASSETS") ?? "repo" },
		auth: createAuth,
		search,
		webhooks,
	});

	return { cms, search };
}

/** Shared, since next.js loads this module separately for pages, route handlers, and the proxy. */
export const { cms, search } = createSingleton("cms", create);
