import { createHash } from "node:crypto";

import { Result, TaggedError } from "better-result";
import * as v from "valibot";

import type { SealedCodec } from "../auth/sealed.ts";
import { type Actor, canPublish, getAuthor } from "../auth/types.ts";
import type { Drafts } from "../drafts.ts";
import { createLimiter } from "../concurrency.ts";
import type { AssetStorage } from "./assets.ts";
import type { MediaEntryData } from "../shared/media-collection.ts";
import {
	type MediaContentType,
	isMediaContentType,
	mediaContentTypes,
} from "../shared/content-types.ts";
import type { Config } from "../schema/config.ts";
import { slugify } from "../shared/slug.ts";
import { type ContentStorage, type Revision, resolvePublished } from "../storage/types.ts";
import { type EntryUsage, findUsages } from "../usages.ts";
import {
	EntryExistsError,
	type WriteError,
	type WriteResult,
	createForbiddenError,
	createWriter,
} from "../writer.ts";

export class MediaUploadError extends TaggedError("MediaUploadError")<{
	readonly code: "file-too-large" | "unsupported-file-type" | "upload-expired" | "upload-failed";
	readonly message: string;
}> {}

/** There is an entry with the same file. */
export class MediaFileExistsError extends TaggedError("MediaFileExistsError")<{
	readonly message: string;
	readonly id: string;
}> {}

export class MediaInUseError extends TaggedError("MediaInUseError")<{
	readonly message: string;
	readonly usages: ReadonlyArray<MediaUsage>;
}> {}

export type MediaUsage = EntryUsage;

/** What was announced with `createUpload()`. Sealed, so that nothing else can be uploaded, or completed. */
export const UploadTokenSchema = v.object({
	id: v.string(),
	storage: v.string(),
	key: v.string(),
	filename: v.string(),
	contentType: v.picklist(Object.keys(mediaContentTypes) as Array<MediaContentType>),
	size: v.number(),
	hash: v.optional(v.string()),
	/** Whether the browser uploads to the asset storage itself, so that the server has not seen the file. */
	isDirect: v.optional(v.boolean()),
	/** The email address of who started the upload, which is also what identifies authors of commits. */
	uploadedBy: v.string(),
});

export type UploadToken = v.InferOutput<typeof UploadTokenSchema>;

/** In seconds. Long enough for large files, on slow connections. */
const uploadMaxAge = 60 * 60;

/** In seconds, for direct uploads, which only have to start by then. Until it expires, the url could replace the file. */
const uploadUrlMaxAge = 5 * 60;

export interface Upload {
	id: string;
	/** Pass this to `complete()`, once the file is uploaded. */
	token: string;
	/** `PUT` the file here, with the given headers. */
	url: string;
	headers: Record<string, string>;
}

export interface MediaService {
	/** Validates an upload, and returns where to `PUT` the file. The media entry is created by `complete()`. */
	createUpload: (params: {
		filename: string;
		contentType: string;
		size: number;
		/** The sha-256 of the file, as hex. With it, files which already have an entry are refused. */
		hash?: string;
		/** Uploads the file even if it already has an entry, e.g. for another alternative text. */
		allowDuplicate?: boolean;
		actor: Actor;
	}) => Promise<Result<Upload, MediaFileExistsError | MediaUploadError>>;
	/** Stores a file uploaded through the server, i.e. when the asset storage has no direct upload urls. */
	receiveUpload: (params: {
		token: string;
		content: Uint8Array;
		actor: Actor;
	}) => Promise<Result<void, MediaUploadError>>;
	/** Creates the media entry for an uploaded file. Resolves with its id too. */
	complete: (params: {
		token: string;
		width?: number;
		height?: number;
		alt?: string;
		actor: Actor;
	}) => Promise<Result<WriteResult & { id: string }, MediaUploadError | WriteError>>;
	/** Entries which reference the media entry, in their published version or a draft. */
	findUsages: (id: string) => Promise<Array<MediaUsage>>;
	/** Only for editors. Deletes the media entry and its file - unless it is still used. */
	remove: (params: {
		id: string;
		revision: Revision;
		actor: Actor;
	}) => Promise<Result<WriteResult | undefined, MediaInUseError | WriteError>>;
}

function createFileHash(content: Uint8Array): string {
	return createHash("sha256").update(content).digest("hex");
}

/** In chunks, since direct uploads can be large. */
async function createBlobHash(file: Blob): Promise<string> {
	const hash = createHash("sha256");

	for await (const chunk of file.stream()) {
		hash.update(chunk);
	}

	return hash.digest("hex");
}

function formatSize(bytes: number): string {
	return `${String(Math.round(bytes / 1024 / 1024))} mb`;
}

/** Ids are random, since many uploads share file names like `image.jpg` - but start with the name, to be readable. */
function createId(filename: string): string {
	const name = slugify(filename.replace(/\.[^.]*$/, ""))
		.slice(0, 40)
		.replace(/-+$/, "");
	const random = Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) =>
		(byte % 36).toString(36),
	).join("");

	return `${name === "" ? "file" : name}-${random}`;
}

function createFilename(filename: string, contentType: MediaContentType): string {
	const name = slugify(filename.replace(/\.[^.]*$/, ""))
		.slice(0, 80)
		.replace(/-+$/, "");

	return `${name === "" ? "file" : name}.${mediaContentTypes[contentType]}`;
}

export function createMediaService(params: {
	config: Config;
	storage: ContentStorage;
	drafts: Drafts;
	/** The name of the media collection in the config. */
	collection: string;
	/** All configured asset storages - including ones which only serve files uploaded before switching storages. */
	assets: Readonly<Record<string, AssetStorage>>;
	/** Where new uploads go. */
	uploadTo: string;
	uploadTokens: SealedCodec<UploadToken>;
	/** In bytes. */
	maxSize: number;
}): MediaService {
	const { config, storage, drafts, collection, assets, uploadTo, uploadTokens, maxSize } = params;

	const writer = createWriter({ config, storage });
	const mediaCollection = config.collections[collection];

	if (mediaCollection == null) {
		throw new Error(`The media collection "${collection}" is not configured.`);
	}

	function getAssets(name: string): AssetStorage {
		const asset = assets[name];

		if (asset == null) {
			throw new Error(`The "${name}" asset storage is not configured.`);
		}

		return asset;
	}

	async function readPublished(id: string): Promise<Partial<MediaEntryData> | undefined> {
		return (await storage.read(
			await resolvePublished(storage),
			`${mediaCollection!.path}/${id}`,
		)) as Partial<MediaEntryData> | undefined;
	}

	/** Entries without a hash are compared by size first, so that only few files have to be read, if any. */
	async function hasContent(
		entry: Partial<MediaEntryData>,
		{ hash, size }: { hash: string; size: number },
	): Promise<boolean> {
		if (entry.hash != null) {
			return entry.hash === hash;
		}

		if (entry.size !== size || entry.storage == null || entry.key == null) {
			return false;
		}

		try {
			const file = await assets[entry.storage]?.get(entry.key);

			return file != null && (await createBlobHash(file)) === hash;
		} catch {
			/** Another file which cannot be read is no reason to refuse this one. */
			return false;
		}
	}

	async function findDuplicate(file: { hash: string; size: number }): Promise<string | undefined> {
		const revision = await resolvePublished(storage);
		const limit = createLimiter(50);
		const ids = await storage.list(revision, mediaCollection!.path);

		const entries = await Promise.all(
			ids.map(async (id) => {
				const path = `${mediaCollection!.path}/${id}`;
				const data = await limit(() => storage.read(revision, path));

				return { id, data: (data ?? {}) as Partial<MediaEntryData> };
			}),
		);

		/** Those with a hash first, which do not need to be read. */
		for (const { id, data } of entries.toSorted(
			(a, b) => Number(b.data.hash != null) - Number(a.data.hash != null),
		)) {
			// oxlint-disable-next-line no-await-in-loop
			if (await hasContent(data, file)) {
				return id;
			}
		}

		return undefined;
	}

	/** Uploads are only valid for who started them. */
	async function unsealUpload(
		token: string,
		actor: Actor,
	): Promise<Result<UploadToken, MediaUploadError>> {
		const upload = await uploadTokens.unseal(token);

		return upload != null && upload.uploadedBy === actor.identity.email
			? Result.ok(upload)
			: Result.err(
					new MediaUploadError({
						code: "upload-expired",
						message: "The upload has expired. Please try again.",
					}),
				);
	}

	function findMediaUsages(id: string): Promise<Array<EntryUsage>> {
		return findUsages({ config, storage, drafts }, { collection, id });
	}

	return {
		async createUpload({ filename, contentType, size, hash, allowDuplicate = false, actor }) {
			if (!isMediaContentType(contentType)) {
				return Result.err(
					new MediaUploadError({
						code: "unsupported-file-type",
						message: `Files of type "${contentType}" cannot be uploaded.`,
					}),
				);
			}

			if (!Number.isInteger(size) || size <= 0 || size > maxSize) {
				return Result.err(
					new MediaUploadError({
						code: "file-too-large",
						message: `Files must be smaller than ${formatSize(maxSize)}.`,
					}),
				);
			}

			const duplicate =
				hash != null && !allowDuplicate ? await findDuplicate({ hash, size }) : undefined;

			if (duplicate != null) {
				return Result.err(
					new MediaFileExistsError({
						message: "This file is already in the media library.",
						id: duplicate,
					}),
				);
			}

			const id = createId(filename);
			const target = getAssets(uploadTo);
			const key = target.createKey(id, createFilename(filename, contentType));
			const headers = { "content-type": contentType };
			const directUrl = await target.createUploadUrl({
				key,
				contentType,
				expiresIn: uploadUrlMaxAge,
			});

			const token = await uploadTokens.seal(
				{
					id,
					storage: target.name,
					key,
					filename,
					contentType,
					size,
					hash,
					isDirect: directUrl != null,
					uploadedBy: actor.identity.email,
				},
				{ maxAge: uploadMaxAge },
			);

			return Result.ok({
				id,
				token,
				url: directUrl ?? `/api/cms/media/uploads/${token}`,
				headers,
			});
		},

		async receiveUpload({ token, content, actor }) {
			const unsealed = await unsealUpload(token, actor);

			if (unsealed.isErr()) {
				return unsealed;
			}

			const upload = unsealed.value;

			/** Files are cached forever, so they are never replaced once there is an entry. */
			if (
				content.byteLength !== upload.size ||
				(upload.hash != null && createFileHash(content) !== upload.hash) ||
				(await readPublished(upload.id)) !== undefined
			) {
				return Result.err(
					new MediaUploadError({
						code: "upload-failed",
						message: "The file does not match the announced upload, or was uploaded already.",
					}),
				);
			}

			await getAssets(upload.storage).put({
				key: upload.key,
				content,
				contentType: upload.contentType,
				author: getAuthor(actor),
			});

			return Result.ok(undefined);
		},

		async complete({ token, width, height, alt = "", actor }) {
			const unsealed = await unsealUpload(token, actor);

			if (unsealed.isErr()) {
				return unsealed;
			}

			const {
				id,
				key,
				filename,
				contentType,
				size,
				hash,
				isDirect,
				storage: name,
			} = unsealed.value;

			/** Before anything else, since the file belongs to the entry then. */
			if ((await readPublished(id)) !== undefined) {
				return Result.err(new EntryExistsError({ message: "The upload was completed already." }));
			}

			const target = getAssets(name);
			const stat = await target.stat(key);

			if (stat == null) {
				return Result.err(
					new MediaUploadError({
						code: "upload-failed",
						message: "The file was not uploaded. Please try again.",
					}),
				);
			}

			/** Presigned urls cannot limit the size, so it is checked afterwards. */
			if (stat.size !== size) {
				await target.delete(key);

				return Result.err(
					stat.size > maxSize
						? new MediaUploadError({
								code: "file-too-large",
								message: `Files must be smaller than ${formatSize(maxSize)}.`,
							})
						: new MediaUploadError({
								code: "upload-failed",
								message: "The file does not match the announced upload.",
							}),
				);
			}

			/** `receiveUpload()` has checked it otherwise. Entries must not have a wrong one, which finds the wrong file. */
			if (hash != null && isDirect === true) {
				const file = await target.get(key);

				if (file == null || (await createBlobHash(file)) !== hash) {
					await target.delete(key);

					return Result.err(
						new MediaUploadError({
							code: "upload-failed",
							message: "The file does not match the announced upload.",
						}),
					);
				}
			}

			const [defaultLocale] = mediaCollection.translationLocales;

			const result = await writer.save({
				target: { kind: "collection", collection, id },
				data: {
					/** Not translated yet, unless there is an alternative text. */
					...(defaultLocale != null
						? { translations: alt !== "" ? { [defaultLocale]: { alt } } : {} }
						: { alt }),
					filename,
					contentType,
					size,
					...(width != null ? { width: Math.round(width) } : {}),
					...(height != null ? { height: Math.round(height) } : {}),
					storage: name,
					key,
					...(hash != null ? { hash } : {}),
				},
				expect: { type: "absent" },
				author: getAuthor(actor),
				action: "upload",
			});

			return result.isOk() ? Result.ok({ ...result.value, id }) : result;
		},

		findUsages: findMediaUsages,

		async remove({ id, revision, actor }) {
			if (!canPublish(actor)) {
				return Result.err(createForbiddenError());
			}

			const usages = await findMediaUsages(id);

			if (usages.length > 0) {
				return Result.err(
					new MediaInUseError({
						message: "This file is still used, and cannot be deleted.",
						usages,
					}),
				);
			}

			/** Not the version of a draft, or of the `revision` from the request, which could name another file. */
			const file = await readPublished(id);
			const result = await drafts.remove({
				target: { kind: "collection", collection, id },
				revision,
				actor,
			});

			/** After the entry, so that a failure leaves an unused file behind, rather than an entry without its file. */
			if (result.isOk() && file?.storage != null && file.key != null) {
				const asset = getAssets(file.storage);

				/** Only the file which was uploaded for this entry, even if someone changed the key in the repository. */
				if (file.key === asset.createKey(id, file.key.slice(file.key.lastIndexOf("/") + 1))) {
					await asset.delete(file.key);
				}
			}

			return result;
		},
	};
}
