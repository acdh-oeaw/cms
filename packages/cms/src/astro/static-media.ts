import { mkdir, writeFile } from "node:fs/promises";
import * as path from "node:path";

import { createLimiter } from "../concurrency.ts";
import { serveFile } from "../media-api.ts";
import type { StaticFiles } from "../static-files.ts";

/** Images are also limited by their service, see `createSharpImageService()`. */
const concurrency = 8;

/**
 * Writes the files which pages link to, with what the `/media/` route would respond. Rejects if there is one without a
 * file, since nothing could serve it later.
 */
export async function writeStaticFiles(files: StaticFiles, directory: string): Promise<void> {
	const limit = createLimiter(concurrency);

	await Promise.all(
		Array.from(files, ([target, { cms, url }]) =>
			limit(async () => {
				const [id = "", file = ""] = url.split("?")[0]!.split("/").slice(2);
				const response = await serveFile(cms, { url: new URL(url, cms.baseUrl) }, { id, file });

				if (!response.ok) {
					throw new Error(
						`The file "${url}" is used in a page, but could not be created (status ${String(response.status)}).`,
					);
				}

				const output = path.join(directory, target);

				await mkdir(path.dirname(output), { recursive: true });
				await writeFile(output, new Uint8Array(await response.arrayBuffer()));
			}),
		),
	);
}
