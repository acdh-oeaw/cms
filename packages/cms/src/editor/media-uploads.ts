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
	| { status: "done" }
	/** The media library already has the same file: call `acceptExisting()`, or `uploadAnyway()`. */
	| { status: "duplicate"; existing: Option }
	| { status: "error"; error: MediaUploadError }
	| { status: "uploading" }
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
	/** Calls `onUploaded()` with the existing file, instead of uploading the one at this index of `uploads`. */
	acceptExisting: (index: number) => void;
	uploadAnyway: (index: number) => Promise<void>;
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

	function setUpload(index: number, upload: MediaUpload): void {
		setUploads(getState().uploads.map((item, i) => (i === index ? upload : item)));
	}

	/** The files of `uploads`, by index, without the rejected ones, which are last. */
	let accepted: Array<{ file: File; contentType: MediaContentType }> = [];
	let onUploaded: MediaUploadOptions["onUploaded"];

	async function uploadFile(index: number, allowDuplicate: boolean): Promise<void> {
		const { file, contentType } = accepted[index]!;
		const { name } = file;

		const result = await uploadMedia(file, contentType, { allowDuplicate }).catch(() => {
			return { ok: false as const, error: { code: "network" as const } };
		});

		if (result.ok) {
			onUploaded?.(result.data);
			setUpload(index, { name, status: "done" });
		} else if (result.error.code === "file-exists") {
			setUpload(index, { name, status: "duplicate", existing: result.error.file });
		} else {
			setUpload(index, { name, status: "error", error: result.error });
		}
	}

	/** Not if there are messages about other files, which this would remove. */
	function reloadPage(): void {
		const { uploads } = getState();

		if (
			onUploaded == null &&
			uploads.length > 0 &&
			uploads.every((upload) => upload.status === "done")
		) {
			reloadWithoutSearch();
		}
	}

	async function upload(
		files: ReadonlyArray<File>,
		options: MediaUploadOptions = {},
	): Promise<void> {
		const { onlyImages = false } = options;
		const rejected: Array<File> = [];

		accepted = [];
		onUploaded = options.onUploaded;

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

		/** One after another, since every upload is a commit when files are stored in the repository. */
		for (const index of accepted.keys()) {
			// oxlint-disable-next-line no-await-in-loop
			await uploadFile(index, false);
		}

		reloadPage();
	}

	function acceptExisting(index: number): void {
		const upload = getState().uploads[index];

		if (upload?.status === "duplicate") {
			onUploaded?.(upload.existing);
			setUpload(index, { name: upload.name, status: "done" });
		}
	}

	async function uploadAnyway(index: number): Promise<void> {
		const upload = getState().uploads[index];

		if (upload?.status === "duplicate") {
			setUpload(index, { name: upload.name, status: "uploading" });
			await uploadFile(index, true);
			reloadPage();
		}
	}

	return { getState, subscribe, upload, acceptExisting, uploadAnyway };
}
