import type { AssetStorage } from "./assets.ts";

/** The part of `Bun.S3Client` which is needed here - so that other runtimes can wrap another s3 client. */
export interface S3Client {
	presign: (key: string, options: { method: "PUT"; type: string; expiresIn: number }) => string;
	write: (key: string, content: Uint8Array, options: { type: string }) => Promise<unknown>;
	exists: (key: string) => Promise<boolean>;
	stat: (key: string) => Promise<{ size: number }>;
	file: (key: string) => Blob & { exists: () => Promise<boolean> };
	delete: (key: string) => Promise<void>;
}

/**
 * Stores files in an s3-compatible object storage, e.g. ceph's rados gateway. Browsers upload directly, with presigned
 * urls - which requires a cors rule on the bucket allowing `PUT` with a `content-type` header from the site's origin.
 */
export function createS3AssetStorage(params: {
	client: S3Client;
	bucket: string;
	/** Prepended to all keys, e.g. `my-site/`. */
	prefix?: string;
}): AssetStorage {
	const { client, bucket, prefix = "" } = params;

	return {
		name: "s3",

		createKey(id, filename) {
			return `${prefix}media/${id}/${filename}`;
		},

		createUploadUrl({ key, contentType, expiresIn }) {
			return Promise.resolve(client.presign(key, { method: "PUT", type: contentType, expiresIn }));
		},

		async put({ key, content, contentType }) {
			await client.write(key, content, { type: contentType });
		},

		async stat(key) {
			if (!(await client.exists(key))) {
				return undefined;
			}

			const stat = await client.stat(key);

			return { size: stat.size };
		},

		async get(key) {
			const file = client.file(key);

			return (await file.exists()) ? file : undefined;
		},

		async delete(key) {
			await client.delete(key);
		},

		/** Imgproxy reads from the bucket directly - configure it with `IMGPROXY_USE_S3` and the endpoint. */
		getSourceUrl(key) {
			return `s3://${bucket}/${key}`;
		},
	};
}
