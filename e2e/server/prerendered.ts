import * as path from "node:path";

import { githubUrl, prerenderedDeployUrl, prerenderedEnv, prerenderedUrl } from "./env.ts";

/**
 * Stands in for the platform which hosts the prerendered example: builds, and starts it, and does so again whenever its
 * deploy hook is called.
 */

const cwd = path.join(import.meta.dir, "../../apps/example-astro-prerendered");
const env = { ...process.env, ...prerenderedEnv };

let app: Bun.Subprocess | undefined;

/** Like a real platform, which knows the commit it builds. Without a `sha`, it is the latest one. */
async function report(state: "failure" | "pending" | "success", sha?: string): Promise<string> {
	const response = await fetch(`${githubUrl}/test/deployment`, {
		method: "POST",
		body: JSON.stringify({ repository: "prerendered", type: "status", state, sha }),
	});

	return ((await response.json()) as { sha: string }).sha;
}

async function deploy(): Promise<void> {
	const sha = await report("pending");

	const build = Bun.spawn(["bun", "run", "build"], {
		cwd,
		env,
		stdout: "ignore",
		stderr: "inherit",
	});

	/** Like on a real platform, the previous version stays online if a build fails. */
	if ((await build.exited) !== 0) {
		await report("failure", sha);
		throw new Error("The build failed.");
	}

	app?.kill();
	await app?.exited;
	app = Bun.spawn(["bun", "--bun", "./dist/server/entry.mjs"], {
		cwd,
		env,
		stdout: "ignore",
		stderr: "inherit",
	});
	await waitUntilOnline();
	await report("success", sha);
}

async function waitUntilOnline(): Promise<void> {
	const response = await fetch(new URL("/admin/login", prerenderedUrl)).catch(() => undefined);

	if (response == null) {
		await Bun.sleep(100);
		await waitUntilOnline();
	}
}

process.on("exit", () => app?.kill());

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, () => process.exit());
}

let queue = deploy();
await queue;

Bun.serve({
	port: Number(new URL(prerenderedDeployUrl).port),
	async fetch(request) {
		if (request.method === "POST") {
			/** One after another, and without waiting for the build, like a real deploy hook. */
			queue = queue.then(deploy).catch((error: unknown) => {
				console.error(error);
			});

			return new Response(null, { status: 202 });
		}

		/** Ready once the last build is online. Files are replaced earlier, while the app is still about to restart. */
		await queue;

		return fetch(new URL("/admin/login", prerenderedUrl)).then(
			() => new Response("ok"),
			() => new Response(null, { status: 503 }),
		);
	},
});
