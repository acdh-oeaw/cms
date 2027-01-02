/** Shared by the simulated github, the example app, and the tests. Nothing here is a real secret. */

export const appUrl = "http://localhost:3457";
export const githubUrl = "http://localhost:3458";
/** The prerendered example, and its deploy hook. */
export const prerenderedUrl = "http://localhost:3459";
export const prerenderedDeployUrl = "http://localhost:3460";
export const nuxtUrl = "http://localhost:3461";

/** What the simulated platforms report deployments as. */
export const deploymentStatus = "Platform";
export const deploymentWorkflow = "deploy.yaml";

export const webhookSecret = "browser-tests-webhook-secret";

/** The logins of the users which can sign in. */
export const users = { editor: "ed", contributor: "connie" } as const;

const commonEnv = {
	CMS_STORAGE: "github",
	CMS_GITHUB_TOKEN: "browser-tests-token",
	CMS_GITHUB_URL: githubUrl,
	CMS_GITHUB_API_URL: githubUrl,
	CMS_AUTH: "github",
	CMS_GITHUB_CLIENT_ID: "browser-tests",
	CMS_GITHUB_CLIENT_SECRET: "browser-tests",
	CMS_SESSION_SECRET: "browser-tests-session-secret-browser-tests",
	CMS_EDITORS: users.editor,
	CMS_CONTRIBUTORS: users.contributor,
};

export const appEnv = {
	...commonEnv,
	PORT: new URL(appUrl).port,
	BASE_URL: appUrl,
	CMS_GITHUB_REPOSITORY: "owner/repo",
	CMS_GITHUB_WEBHOOK_SECRET: webhookSecret,
	CMS_ASSETS: "repo",
};

export const prerenderedEnv = {
	...commonEnv,
	HOST: "localhost",
	PORT: new URL(prerenderedUrl).port,
	BASE_URL: prerenderedUrl,
	CMS_GITHUB_REPOSITORY: "owner/prerendered",
	DEPLOY_HOOK_URL: prerenderedDeployUrl,
	CMS_GITHUB_DEPLOYMENT_STATUS: deploymentStatus,
};

export const nuxtEnv = {
	...commonEnv,
	PORT: new URL(nuxtUrl).port,
	BASE_URL: nuxtUrl,
	CMS_GITHUB_REPOSITORY: "owner/nuxt",
	CMS_GITHUB_DEPLOYMENT_WORKFLOW: deploymentWorkflow,
	CMS_GITHUB_WEBHOOK_SECRET: webhookSecret,
};
