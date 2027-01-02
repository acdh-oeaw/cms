import type { GitHubClient } from "../github/client.ts";
import type { DeploymentStatus, Deployments } from "./types.ts";

/** Github does not count requests against the rate limit when nothing changed, and editors ask every few seconds. */
function createCachedRequest<T>(client: GitHubClient): (path: string) => Promise<T | undefined> {
	const maxEntries = 50;
	const responses = new Map<string, { data: T; etag: string | undefined }>();

	return async function request(path) {
		const cached = responses.get(path);
		const response = await client.requestConditional<T>({ path, etag: cached?.etag });

		if (response.status === "not-modified") {
			return cached!.data;
		}

		responses.delete(path);

		if (response.status === "not-found") {
			return undefined;
		}

		responses.set(path, response);

		if (responses.size > maxEntries) {
			responses.delete(responses.keys().next().value!);
		}

		return response.data;
	};
}

interface CombinedStatus {
	statuses: ReadonlyArray<{ context: string; state: "error" | "failure" | "pending" | "success" }>;
}

/**
 * For platforms which report deployments as commit statuses, e.g. vercel. The token, or github app, needs the repository
 * permission "Commit statuses: Read-only".
 *
 * @see {@link https://docs.github.com/en/rest/commits/statuses#get-the-combined-status-for-a-specific-reference}
 */
export function createGitHubStatusDeployments(params: {
	client: GitHubClient;
	/** The name of the status, e.g. `Vercel`, or `Vercel – <project>` with several projects for one repository. */
	context: string;
	/** The branch with the published content, `main` by default. */
	branch?: string;
}): Deployments {
	const { client, context, branch = "main" } = params;

	const request = createCachedRequest<CombinedStatus>(client);

	async function getRefStatus(ref: string): Promise<DeploymentStatus | undefined> {
		const response = await request(`/commits/${encodeURIComponent(ref)}/status?per_page=100`);
		const state = response?.statuses.find((status) => status.context === context)?.state;

		switch (state) {
			case undefined: {
				return undefined;
			}

			case "success": {
				return "ready";
			}

			case "pending": {
				return "pending";
			}

			case "error":
			case "failure": {
				return "failed";
			}
		}
	}

	return {
		async getStatus(revision) {
			const status = await getRefStatus(revision);

			/** Platforms can skip a commit when there already is a newer one, which includes it. */
			return status === "ready" ? status : ((await getRefStatus(branch)) ?? status);
		},
	};
}

interface WorkflowRuns {
	workflow_runs: ReadonlyArray<{
		head_sha: string;
		event: string;
		status: string | null;
		conclusion: string | null;
	}>;
}

/**
 * For sites which are deployed by a github actions workflow, which must only succeed once the new version is online. The
 * token, or github app, needs the repository permission "Actions: Read-only".
 *
 * @see {@link https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow}
 */
export function createGitHubActionsDeployments(params: {
	client: GitHubClient;
	/** The file name of the workflow which is started by a push, e.g. `validate.yaml` - also if it calls another one. */
	workflow: string;
	/** The branch with the published content, `main` by default. */
	branch?: string;
}): Deployments {
	const { client, workflow, branch = "main" } = params;

	const request = createCachedRequest<WorkflowRuns>(client);
	const query = new URLSearchParams({ branch, per_page: "30" });
	const path = `/actions/workflows/${encodeURIComponent(workflow)}/runs?${String(query)}`;

	return {
		async getStatus(revision) {
			const response = await request(path);
			/** The latest first. The branch of a pull request from a fork can have the same name. */
			const runs = (response?.workflow_runs ?? []).filter(
				({ event }) => !event.startsWith("pull_request"),
			);
			const index = runs.findLastIndex((run) => run.head_sha === revision);

			if (index === -1) {
				return undefined;
			}

			/** Later ones include the revision too. */
			const candidates = runs.slice(0, index + 1);

			if (candidates.some((run) => run.conclusion === "success")) {
				return "ready";
			}

			/** Github cancels a waiting run when there is a newer one, so what counts is whether any is left. */
			return candidates.some((run) => run.status !== "completed") ? "pending" : "failed";
		},
	};
}
