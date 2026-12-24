import {
	type Collection,
	type InferEntry,
	type TranslatedCollection,
	collection,
} from "../schema/config.ts";
import { number, optional, readOnly, select, text, textarea } from "../schema/fields.ts";

/** Content types which can be uploaded, with the file extension they are stored with. */
export const mediaContentTypes = {
	"application/pdf": "pdf",
	"image/avif": "avif",
	"image/gif": "gif",
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/svg+xml": "svg",
	"image/webp": "webp",
} as const;

export type MediaContentType = keyof typeof mediaContentTypes;

export function isMediaContentType(value: string): value is MediaContentType {
	return Object.hasOwn(mediaContentTypes, value);
}

/** Raster images, which imgproxy can resize and convert. */
export function isRasterImage(contentType: string): boolean {
	return contentType.startsWith("image/") && contentType !== "image/svg+xml";
}

/** Describe the image, so they can be translated. */
const mediaTextFields = {
	alt: textarea({
		label: "Alternative text",
		description:
			"Describes the image for people who cannot see it, e.g. with a screen reader. Leave empty if the image is purely decorative.",
	}),
	caption: optional(textarea({ label: "Caption" })),
	credit: optional(
		text({ label: "Credit", description: "E.g. the photographer, or the copyright holder." }),
	),
	license: optional(text({ label: "License", description: "E.g. CC BY 4.0." })),
};

/** Describe the file. */
const mediaFileFields = {
	filename: readOnly(text({ label: "File name" })),
	contentType: readOnly(
		select({
			label: "File type",
			options: Object.keys(mediaContentTypes).map((value) => {
				return { value: value as MediaContentType, label: value };
			}),
			defaultValue: "image/jpeg",
		}),
	),
	size: readOnly(number({ label: "File size (bytes)", integer: true })),
	width: optional(readOnly(number({ label: "Width (pixels)", integer: true }))),
	height: optional(readOnly(number({ label: "Height (pixels)", integer: true }))),
	/** The `name` of an `AssetStorage` - any text, so that storages can be added without changing the schema. */
	storage: readOnly(text({ label: "Storage" })),
	key: readOnly(text({ label: "Storage key" })),
};

const mediaFields = { ...mediaTextFields, ...mediaFileFields };

export type MediaFields = typeof mediaFields;

export type MediaEntryData = InferEntry<Collection<MediaFields>>;

/** The media collection must be configured with this name - image fields refer to it. */
export const mediaCollectionName = "media";

/** The url of the file as uploaded, served by `/media/[id]/[file]`. */
export function getMediaUrl(id: string, data: Pick<MediaEntryData, "key">): string {
	return `/media/${id}/${data.key.slice(data.key.lastIndexOf("/") + 1)}`;
}

/**
 * The media library: one entry per uploaded file, holding its metadata - the file itself is stored with an asset
 * storage, see `assets.ts`. Entries are created by uploading, so the file metadata cannot be edited.
 *
 * With `translated`, alternative text, caption, credit, and license are translated to the config's `locales`.
 */
export function createMediaCollection(params: {
	path?: string;
	translated: true;
}): TranslatedCollection<typeof mediaFileFields, typeof mediaTextFields>;
export function createMediaCollection(params?: {
	path?: string;
	translated?: false;
}): Collection<MediaFields>;
export function createMediaCollection(
	params: { path?: string; translated?: boolean } = {},
): Collection<MediaFields> | TranslatedCollection<typeof mediaFileFields, typeof mediaTextFields> {
	const { path = "content/media", translated = false } = params;

	const common = { label: "Media", path, slug: { from: "filename" } } as const;

	return translated
		? collection({ ...common, fields: mediaFileFields, translatedFields: mediaTextFields })
		: collection({ ...common, fields: mediaFields });
}
