import { setImmediate } from "node:timers";

import type { GitHubClient } from "../../github/client.ts";

/** Github gives up on requests after 10 seconds. A batch of this size takes about one. */
const maxBatchCount = 100;
const maxBatchSize = 2 * 1024 * 1024;

interface PendingBlob {
	sha: string;
	/** In bytes. */
	size: number;
	resolve: (text: string) => void;
	reject: (error: unknown) => void;
}

/**
 * Reads blobs which are requested at the same time, e.g. all entries of a collection, in batches. One request per blob
 * would exceed github's rate limits - 900 requests per minute, and 5000 per hour - on sites with many entries.
 */
export function createBlobLoader(
	client: GitHubClient,
): (sha: string, size: number) => Promise<string> {
	let pending: Array<PendingBlob> = [];

	async function readBlob(sha: string): Promise<string> {
		const text = await client.request<string>({ path: `/git/blobs/${sha}`, raw: true });

		if (text == null) {
			throw new Error(`Blob "${sha}" does not exist.`);
		}

		return text;
	}

	async function loadBatch(batch: ReadonlyArray<PendingBlob>): Promise<void> {
		try {
			const texts =
				batch.length > 1 ? await client.readBlobs(batch.map(({ sha }) => sha)) : undefined;

			for (const { sha, resolve, reject } of batch) {
				const text = texts?.get(sha);

				if (text != null) {
					resolve(text);
				} else {
					readBlob(sha).then(resolve, reject);
				}
			}
		} catch (error) {
			for (const { reject } of batch) {
				reject(error);
			}
		}
	}

	function loadPending(): void {
		const blobs = pending;
		pending = [];

		let batch: Array<PendingBlob> = [];
		let batchSize = 0;

		for (const blob of blobs) {
			if (batch.length === maxBatchCount || batchSize + blob.size > maxBatchSize) {
				void loadBatch(batch);
				batch = [];
				batchSize = 0;
			}

			batch.push(blob);
			batchSize += blob.size;
		}

		void loadBatch(batch);
	}

	return (sha, size) => {
		return new Promise((resolve, reject) => {
			if (pending.length === 0) {
				/** After all reads which are already on their way, e.g. waiting for the same tree. */
				setImmediate(loadPending);
			}

			pending.push({ sha, size, resolve, reject });
		});
	};
}
