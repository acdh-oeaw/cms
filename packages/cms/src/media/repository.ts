import type { CommitMessage } from "../schema/config.ts";
import { type ContentStorage, publishedRef } from "../storage/types.ts";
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

	async function resolvePublished(): Promise<string> {
		const revision = await storage.resolve(publishedRef);

		if (revision == null) {
			throw new Error(`Ref "${publishedRef}" does not exist.`);
		}

		return revision;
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
			const revision = await resolvePublished();
			const result = await storage.commit({
				ref: publishedRef,
				expectedRevision: revision,
				changes: [{ type: "put-file", path: key, content }],
				message,
				author,
			});

			/** A new path, so a conflict only means someone else committed in the meantime: try once more. */
			if (result.isErr()) {
				const retry = await storage.commit({
					ref: publishedRef,
					expectedRevision: await resolvePublished(),
					changes: [{ type: "put-file", path: key, content }],
					message,
					author,
				});

				retry.unwrap();
			}
		},

		async stat(key) {
			const content = await storage.readFile(await resolvePublished(), key);

			return content != null ? { size: content.byteLength } : undefined;
		},

		async get(key) {
			const content = await storage.readFile(await resolvePublished(), key);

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
