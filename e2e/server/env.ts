/** Shared by the simulated github, the example app, and the tests. Nothing here is a real secret. */

export const appUrl = "http://localhost:3457";
export const githubUrl = "http://localhost:3458";
export const webhookSecret = "browser-tests-webhook-secret";

/** The logins of the users which can sign in. */
export const users = { editor: "ed", contributor: "connie" } as const;

export const appEnv = {
	PORT: new URL(appUrl).port,
	BASE_URL: appUrl,
	CMS_STORAGE: "github",
	CMS_GITHUB_REPOSITORY: "owner/repo",
	CMS_GITHUB_TOKEN: "browser-tests-token",
	CMS_GITHUB_URL: githubUrl,
	CMS_GITHUB_API_URL: githubUrl,
	CMS_GITHUB_WEBHOOK_SECRET: webhookSecret,
	CMS_ASSETS: "repo",
	CMS_AUTH: "github",
	CMS_GITHUB_OAUTH_CLIENT_ID: "browser-tests",
	CMS_GITHUB_OAUTH_CLIENT_SECRET: "browser-tests",
	CMS_SESSION_SECRET: "browser-tests-session-secret-browser-tests",
	CMS_EDITORS: users.editor,
	CMS_CONTRIBUTORS: users.contributor,
};
