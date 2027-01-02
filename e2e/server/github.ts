import { createHmac } from "node:crypto";
import * as path from "node:path";

import { createFakeGitHub } from "../../packages/cms/tests/github/fake-github.ts";
import {
	appUrl,
	deploymentStatus,
	deploymentWorkflow,
	githubUrl,
	nuxtUrl,
	users,
	webhookSecret,
} from "./env.ts";

/**
 * Stands in for github: its api, on top of the fake used by the unit tests, and its sign-in. Everything is in memory, and
 * starts with the content of the example apps, which is never changed.
 */

async function createRepository(app: string) {
	const root = path.join(import.meta.dir, "../../apps", app);
	const files: Record<string, string> = {};

	for await (const file of new Bun.Glob("content/**/index.json").scan(root)) {
		files[file] = await Bun.file(path.join(root, file)).text();
	}

	return createFakeGitHub({ files });
}

const github = await createRepository("example-next");
/** By the name of the repository. */
const repositories: Record<string, typeof github> = {
	repo: github,
	prerendered: await createRepository("example-astro-prerendered"),
	nuxt: await createRepository("example-nuxt"),
};

/** Each fake has a single repository, which is always called `owner/repo`. */
function handleApi(url: URL, request: Request, body: string): Promise<Response> {
	const name =
		url.pathname === "/graphql"
			? (JSON.parse(body) as { variables: { repo: string } }).variables.repo
			: url.pathname.split("/")[3];
	const target = new URL(url);
	target.pathname = url.pathname.replace(/^\/repos\/owner\/[^/]+/, "/repos/owner/repo");

	return (repositories[name ?? ""] ?? github).fetch(target, {
		method: request.method,
		headers: request.headers,
		body: body || undefined,
	});
}

/** Commits versions of an entry, one after another, and announces them to the app like github does. */
async function push(request: Request): Promise<Response> {
	const {
		entry,
		versions,
		repository = "repo",
	} = (await request.json()) as { entry: string; versions: Array<unknown>; repository?: string };
	const target = repositories[repository]!;
	const before = target.ref("main");

	for (const data of versions) {
		target.push("main", { [`${entry}/index.json`]: JSON.stringify(data) });
	}

	const body = JSON.stringify({ ref: "refs/heads/main", before, after: target.ref("main") });
	const signature = createHmac("sha256", webhookSecret).update(body).digest("hex");
	const response = await fetch(`${repository === "nuxt" ? nuxtUrl : appUrl}/api/webhooks/github`, {
		method: "POST",
		headers: { "x-github-event": "push", "x-hub-signature-256": `sha256=${signature}` },
		body,
	});

	return new Response(await response.text(), { status: response.status });
}

/** Reports the deployment of the latest commit, as a commit status, or as a workflow run. Returns the commit. */
async function reportDeployment(request: Request): Promise<Response> {
	const {
		repository,
		type,
		state,
		sha = repositories[repository]!.ref("main")!,
	} = (await request.json()) as {
		repository: string;
		type: "run" | "status";
		state: string;
		sha?: string;
	};
	const target = repositories[repository]!;

	if (type === "run") {
		target.setRun(deploymentWorkflow, sha, state);
	} else {
		target.setStatus(sha, deploymentStatus, state);
	}

	return Response.json({ sha });
}

/** Instead of a password, the page asks who to sign in as. */
function authorize(url: URL): Response {
	const links = Object.values(users).map((login) => {
		const callback = new URL(url.searchParams.get("redirect_uri")!);
		callback.searchParams.set("code", login);
		callback.searchParams.set("state", url.searchParams.get("state")!);

		return `<a href="${Bun.escapeHTML(callback.href)}">${login}</a>`;
	});

	return new Response(`<!doctype html><title>GitHub</title>${links.join(" ")}`, {
		headers: { "content-type": "text/html" },
	});
}

function getUser(request: Request): Response {
	const login = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
	const id = Object.values<string>(users).indexOf(login) + 1;

	return id > 0
		? Response.json({ id, login, name: login, email: null })
		: Response.json({ message: "Bad credentials" }, { status: 401 });
}

Bun.serve({
	port: Number(new URL(githubUrl).port),
	async fetch(request) {
		const url = new URL(request.url);

		switch (url.pathname) {
			case "/": {
				return new Response("ok");
			}

			case "/test/push": {
				return push(request);
			}

			case "/test/deployment": {
				return reportDeployment(request);
			}

			case "/login/oauth/authorize": {
				return authorize(url);
			}

			case "/login/oauth/access_token": {
				const { code } = (await request.json()) as { code: string };

				return Response.json({ access_token: code });
			}

			case "/user": {
				return getUser(request);
			}

			default: {
				return handleApi(url, request, await request.text());
			}
		}
	},
});
