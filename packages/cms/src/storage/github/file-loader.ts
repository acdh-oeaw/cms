import { setImmediate } from "node:timers";

import type { FileResponse, GitHubClient } from "../../github/client.ts";

/** Sizes are not known before, and github gives up on requests after 10 seconds. */
const maxBatchCount = 50;

interface PendingFile {
	revision: string;
	path: string;
	resolve: (response: FileResponse) => void;
	reject: (error: unknown) => void;
}

/**
 * Reads files at any commit, without its tree, which lists all files of the repository. Files which are requested at
 * the same time, e.g. of all drafts, are read in batches.
 */
export function createFileLoader(
	client: GitHubClient,
): (revision: string, path: string) => Promise<FileResponse> {
	let pending: Array<PendingFile> = [];

	async function loadBatch(batch: ReadonlyArray<PendingFile>): Promise<void> {
		try {
			const responses = await client.readFiles(
				batch.map(({ revision, path }) => {
					return { revision, path };
				}),
			);

			for (const [index, { resolve }] of batch.entries()) {
				resolve(responses[index]!);
			}
		} catch (error) {
			for (const { reject } of batch) {
				reject(error);
			}
		}
	}

	function loadPending(): void {
		const files = pending;
		pending = [];

		for (let index = 0; index < files.length; index += maxBatchCount) {
			void loadBatch(files.slice(index, index + maxBatchCount));
		}
	}

	return (revision, path) => {
		return new Promise((resolve, reject) => {
			if (pending.length === 0) {
				/** After all reads which are already on their way. */
				setImmediate(loadPending);
			}

			pending.push({ revision, path, resolve, reject });
		});
	};
}
