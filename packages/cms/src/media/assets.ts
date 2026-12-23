import type { Author } from "../storage/types.ts";

/**
 * Stores uploaded files. Media entries record which storage holds their file, so that files uploaded before switching
 * storages can still be served.
 *
 * Implement this interface to store files elsewhere, and pass it to `createCms()` in `assets.storages`.
 */
export interface AssetStorage {
	/** Recorded in media entries, so it must be unique, and must not change once files were uploaded. */
	readonly name: string;
	/** The key of a new file, unique per media entry. */
	createKey: (id: string, filename: string) => string;
	/**
	 * A url the browser can `PUT` the file to directly, e.g. a presigned s3 url - or `undefined`, to upload through the
	 * server with `put()`.
	 */
	createUploadUrl: (params: {
		key: string;
		contentType: string;
		expiresIn: number;
	}) => Promise<string | undefined>;
	put: (params: {
		key: string;
		content: Uint8Array;
		contentType: string;
		author: Author;
	}) => Promise<void>;
	stat: (key: string) => Promise<{ size: number } | undefined>;
	/** The file contents, for serving it - or `undefined` if there is no such file. */
	get: (key: string) => Promise<Blob | undefined>;
	delete: (key: string) => Promise<void>;
	/** Where an external image service, e.g. imgproxy, reads the original from. `publicUrl` is the file's url on the site, see `/media/[id]/[file]`. */
	getSourceUrl: (key: string, publicUrl: string) => string;
}
