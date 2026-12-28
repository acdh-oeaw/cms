import type { AnyCollection, Config } from "../schema/config.ts";
import { isTranslatable, localize } from "../schema/translations.ts";
import { type MediaEntryData, mediaCollectionName } from "../shared/media-collection.ts";

/**
 * The data of a media entry for an image in a page. Without a translation, `alt` is empty - rather than in another
 * language, which screen readers would mispronounce.
 */
export function getImageData(
	config: Config,
	data: unknown,
	options: { alt?: string; locale?: string },
): MediaEntryData | undefined {
	const { alt, locale } = options;

	if (data == null) {
		return undefined;
	}

	const collection: AnyCollection = config.collections[mediaCollectionName]!;

	/** Only depends on the code, not on content, so this shows up when the image is first rendered. */
	if (isTranslatable(collection) && locale == null && alt == null) {
		throw new Error(
			"Images need a `locale`, or an `alt` text, since the texts of the media collection are translated.",
		);
	}

	const localized = (locale != null ? localize(collection, data, locale) : data) as MediaEntryData;

	return { ...localized, alt: alt ?? localized.alt ?? "" };
}
