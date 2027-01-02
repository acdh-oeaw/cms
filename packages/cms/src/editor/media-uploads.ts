import {
	type MediaContentType,
	getUploadContentType,
	isImage,
	mediaContentTypes,
} from "../shared/content-types.ts";
import { type ApiError, uploadMedia } from "./client.ts";
import type { Option } from "./options.ts";
import { type Store, createStore } from "./store.ts";

const contentTypes = Object.keys(mediaContentTypes) as Array<MediaContentType>;

/** For file inputs. */
export const imageTypes: ReadonlyArray<string> = contentTypes.filter((contentType) =>
	isImage(contentType),
);
/** With file extensions, since the operating system may not know all types, see `getUploadContentType()`. */
export const fileTypes: ReadonlyArray<string> = [
	...contentTypes,
	...contentTypes
		.filter((contentType) => !isImage(contentType))
		.map((contentType) => `.${mediaContentTypes[contentType]}`),
];

/** `network` without a connection. */
export type MediaUploadError = ApiError | { code: "network" } | { code: "unsupported-file-type" };

export type MediaUpload = { name: string } & (
	{ status: "done" } | { status: "error"; error: MediaUploadError } | { status: "uploading" }
);

export interface MediaUploadsState {
	uploads: ReadonlyArray<MediaUpload>;
	isUploading: boolean;
}

export interface MediaUploadOptions {
	/** Called for each uploaded file. Without it, the page reloads once all files are uploaded. */
	onUploaded?: (option: Option) => void;
	onlyImages?: boolean;
}

export interface MediaUploadsStore extends Store<MediaUploadsState> {
	upload: (files: ReadonlyArray<File>, options?: MediaUploadOptions) => Promise<void>;
}

/** Without the search of the media library, which is kept in the url, and may not match the new files. */
function reloadWithoutSearch(): void {
	const url = new URL(window.location.href);

	if (url.searchParams.has("q")) {
		url.searchParams.delete("q");
		window.history.replaceState(window.history.state, "", url);
	}

	window.location.reload();
}

/** Uploads files to the media library, and keeps track of their status. Without any ui, and for any framework. */
export function createMediaUploadsStore(): MediaUploadsStore {
	const { getState, subscribe, update } = createStore<MediaUploadsState>({
		uploads: [],
		isUploading: false,
	});

	function setUploads(uploads: ReadonlyArray<MediaUpload>): void {
		update({ uploads, isUploading: uploads.some((item) => item.status === "uploading") });
	}

	async function upload(
		files: ReadonlyArray<File>,
		options: MediaUploadOptions = {},
	): Promise<void> {
		const { onUploaded, onlyImages = false } = options;
		const accepted: Array<{ file: File; contentType: MediaContentType }> = [];
		const rejected: Array<File> = [];

		for (const file of files) {
			const contentType = getUploadContentType(file);

			if (contentType != null && (!onlyImages || isImage(contentType))) {
				accepted.push({ file, contentType });
			} else {
				rejected.push(file);
			}
		}

		setUploads([
			...accepted.map(({ file }) => {
				return { name: file.name, status: "uploading" as const };
			}),
			...rejected.map((file) => {
				return {
					name: file.name,
					status: "error" as const,
					error: { code: "unsupported-file-type" as const },
				};
			}),
		]);

		/** Reloading the page would remove the messages about these files. */
		let failed = rejected.length > 0;

		/** One after another, since every upload is a commit when files are stored in the repository. */
		for (const [index, { file, contentType }] of accepted.entries()) {
			// oxlint-disable-next-line no-await-in-loop
			const result = await uploadMedia(file, contentType).catch(() => {
				return { ok: false as const, error: { code: "network" as const } };
			});

			const upload: MediaUpload = result.ok
				? { name: file.name, status: "done" }
				: { name: file.name, status: "error", error: result.error };

			if (result.ok) {
				onUploaded?.(result.data);
			} else {
				failed = true;
			}

			setUploads(getState().uploads.map((item, i) => (i === index ? upload : item)));
		}

		if (onUploaded == null && !failed && accepted.length > 0) {
			reloadWithoutSearch();
		}
	}

	return { getState, subscribe, upload };
}
