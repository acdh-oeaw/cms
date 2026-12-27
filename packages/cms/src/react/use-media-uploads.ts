import { useState, useSyncExternalStore } from "react";

import {
	type MediaUploadOptions,
	type MediaUploadsState,
	createMediaUploadsStore,
} from "../editor/media-uploads.ts";

/** Uploads files to the media library, and keeps track of their status, see `createMediaUploadsStore()`. */
export function useMediaUploads(
	options: MediaUploadOptions = {},
): MediaUploadsState & { upload: (files: ReadonlyArray<File>) => Promise<void> } {
	const [uploads] = useState(createMediaUploadsStore);
	const state = useSyncExternalStore(uploads.subscribe, uploads.getState, uploads.getState);

	return { ...state, upload: (files) => uploads.upload(files, options) };
}
