/** Content types which can be uploaded, with the file extension they are stored with. */
export const mediaContentTypes = {
	"application/pdf": "pdf",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
	"application/zip": "zip",
	"audio/mp4": "m4a",
	"audio/mpeg": "mp3",
	"audio/ogg": "ogg",
	"audio/wav": "wav",
	"image/avif": "avif",
	"image/gif": "gif",
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/svg+xml": "svg",
	"image/webp": "webp",
	"text/csv": "csv",
	"text/x-r-markdown": "rmd",
	"video/mp4": "mp4",
} as const;

export type MediaContentType = keyof typeof mediaContentTypes;

export function isMediaContentType(value: string): value is MediaContentType {
	return Object.hasOwn(mediaContentTypes, value);
}

export function isImage(contentType: string | undefined): boolean {
	return contentType?.startsWith("image/") === true;
}

/** What browsers show, or play. Other files are only for download. */
export function isShownInBrowser(contentType: string): boolean {
	return (
		isImage(contentType) ||
		/^(audio|video)\//.test(contentType) ||
		contentType === "application/pdf"
	);
}

/** Raster images, which imgproxy can resize and convert. */
export function isRasterImage(contentType: string): boolean {
	return isImage(contentType) && contentType !== "image/svg+xml";
}

/** A short name for the type of a file, e.g. "pdf". */
export function getContentTypeLabel(contentType: string | undefined): string {
	return contentType != null && isMediaContentType(contentType)
		? mediaContentTypes[contentType]
		: "file";
}

/**
 * The content type to upload a file with. Browsers take it from the operating system, which may not know the type, or
 * use another name, e.g. for csv and zip files on windows, and `audio/x-wav` - so the file extension decides then.
 */
export function getUploadContentType(file: {
	name: string;
	type: string;
}): MediaContentType | undefined {
	if (isMediaContentType(file.type)) {
		return file.type;
	}

	const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase();

	return (Object.keys(mediaContentTypes) as Array<MediaContentType>).find((contentType) => {
		return !isImage(contentType) && mediaContentTypes[contentType] === extension;
	});
}
