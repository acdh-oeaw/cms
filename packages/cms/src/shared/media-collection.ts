import {
	type Collection,
	type InferEntry,
	type TranslatedCollection,
	collection,
} from "../schema/config.ts";
import { number, optional, readOnly, select, text, textarea } from "../schema/fields.ts";
import { type MediaContentType, mediaContentTypes } from "./content-types.ts";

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
	label: optional(
		text({
			label: "Label",
			description:
				"A name to find the file by, which is shown in the admin UI instead of the file name. Not shown on the site.",
		}),
	),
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
	/** To detect files which are uploaded again. Files which were uploaded before this field was added have none. */
	hash: optional(readOnly(text({ label: "Checksum (SHA-256)" }))),
};

const { label, ...fileFields } = mediaFileFields;

const mediaFields = { label, ...mediaTextFields, ...fileFields };

export type MediaFields = typeof mediaFields;

export type MediaEntryData = InferEntry<Collection<MediaFields>>;

export { mediaCollectionName } from "./media-collection-name.ts";

/** What a file is called in the admin ui. */
export function getMediaLabel(data: Pick<MediaEntryData, "filename" | "label">): string {
	const { label = "", filename } = data;

	return label.trim() !== "" ? label : filename;
}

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
