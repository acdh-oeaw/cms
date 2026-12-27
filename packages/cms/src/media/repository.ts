import type { CommitMessage } from "../schema/config.ts";
import { type ContentStorage, resolvePublished } from "../storage/types.ts";
import type { AssetStorage } from "./assets.ts";

/**
 * Commits files to the content repository, next to their media entry's `index.json` - so they are versioned, and
 * deleted, together with the entry. Fine for a moderate number of images, but every file is part of every clone.
 */
export function createRepositoryAssetStorage(params: {
	storage: ContentStorage;
	path: string;
	commitMessage: CommitMessage;
}): AssetStorage {
	const { storage, path, commitMessage } = params;

	/** Media entries tell where their file is, but only files of the media library may be served. */
	async function readFile(key: string): Promise<Uint8Array | undefined> {
		return key.startsWith(`${path}/`)
			? storage.readFile(await resolvePublished(storage), key)
			: undefined;
	}

	return {
		name: "repo",

		createKey(id, filename) {
			return `${path}/${id}/${filename}`;
		},

		createUploadUrl() {
			return Promise.resolve(undefined);
		},

		async put({ key, content, author }) {
			const message = commitMessage({
				action: "upload",
				label: key.slice(key.lastIndexOf("/") + 1),
			});

			/** A new path, so a conflict only means that someone else committed in the meantime. */
			for (let attempt = 1; ; attempt++) {
				// oxlint-disable-next-line no-await-in-loop
				const result = await storage.commit({
					ref: storage.publishedRef,
					// oxlint-disable-next-line no-await-in-loop
					expectedRevision: await resolvePublished(storage),
					changes: [{ type: "put-file", path: key, content }],
					message,
					author,
				});

				if (result.isOk()) {
					return;
				}

				if (attempt === 5) {
					throw result.error;
				}
			}
		},

		async stat(key) {
			const content = await readFile(key);

			return content != null ? { size: content.byteLength } : undefined;
		},

		async get(key) {
			const content = await readFile(key);

			return content != null ? new Blob([content as Uint8Array<ArrayBuffer>]) : undefined;
		},

		delete() {
			/** Deleted together with the media entry's directory. */
			return Promise.resolve();
		},

		getSourceUrl(_key, publicUrl) {
			return publicUrl;
		},
	};
}
