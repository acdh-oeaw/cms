import { expect, test } from "bun:test";

import {
	createGitHubActionsDeployments,
	createGitHubStatusDeployments,
} from "../../src/deployments/github.ts";
import { createGitHubClient, createStaticTokenProvider } from "../../src/github/client.ts";
import { createFakeGitHub } from "./fake-github.ts";

function setup() {
	const github = createFakeGitHub({ files: {} });
	const client = createGitHubClient({
		repository: "owner/repo",
		auth: createStaticTokenProvider("token"),
		fetch: github.fetch,
	});

	return { github, client };
}

test("reads commit statuses, also of a newer commit which includes the revision", async () => {
	const { github, client } = setup();
	const { getStatus } = createGitHubStatusDeployments({ client, context: "Vercel" });
	const first = github.push("main", { a: "1" });

	expect(await getStatus(first)).toBeUndefined();

	github.setStatus(first, "Other", "success");
	expect(await getStatus(first)).toBeUndefined();

	github.setStatus(first, "Vercel", "pending");
	expect(await getStatus(first)).toBe("pending");

	github.setStatus(first, "Vercel", "error");
	expect(await getStatus(first)).toBe("failed");

	/** Without a status of its own, e.g. since it skips deployments. */
	const second = github.push("main", { a: "2" });
	expect(await getStatus(first)).toBe("failed");

	github.setStatus(second, "Vercel", "pending");
	expect(await getStatus(first)).toBe("pending");

	github.setStatus(second, "Vercel", "success");
	expect(await getStatus(first)).toBe("ready");

	/** What is already on the site stays there when a later deployment fails. */
	github.setStatus(first, "Vercel", "success");
	github.setStatus(second, "Vercel", "failure");
	expect(await getStatus(first)).toBe("ready");
});

test("reads workflow runs, also of a newer commit which includes the revision", async () => {
	const { github, client } = setup();
	const { getStatus } = createGitHubActionsDeployments({ client, workflow: "validate.yaml" });
	const first = github.push("main", { a: "1" });

	expect(await getStatus(first)).toBeUndefined();

	github.setRun("validate.yaml", first, "success", "pull_request");
	expect(await getStatus(first)).toBeUndefined();

	github.setRun("validate.yaml", first, "queued");
	expect(await getStatus(first)).toBe("pending");

	github.setRun("validate.yaml", first, "failure");
	expect(await getStatus(first)).toBe("failed");

	const second = github.push("main", { a: "2" });
	github.setRun("validate.yaml", second, "in_progress");
	github.setRun("validate.yaml", first, "cancelled");
	expect(await getStatus(first)).toBe("pending");

	github.setRun("validate.yaml", second, "success");
	expect(await getStatus(first)).toBe("ready");

	/** An older run does not include what was published later. */
	const third = github.push("main", { a: "3" });
	github.setRun("validate.yaml", third, "failure");
	expect(await getStatus(third)).toBe("failed");
	expect(await getStatus(second)).toBe("ready");
});

test("asking again costs no rate limit while nothing changed", async () => {
	const { github, client } = setup();
	const { getStatus } = createGitHubActionsDeployments({ client, workflow: "validate.yaml" });
	const revision = github.push("main", { a: "1" });
	github.setRun("validate.yaml", revision, "in_progress");

	expect(await getStatus(revision)).toBe("pending");
	expect(await getStatus(revision)).toBe("pending");
	expect(github.statuses).toEqual([200, 304]);
});
