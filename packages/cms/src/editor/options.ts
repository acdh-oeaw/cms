import { isImage } from "../shared/content-types.ts";
import { createTextFilter } from "../shared/text-filter.ts";

/** An option of a select, combo box, or media picker. */
export interface Option {
	id: string;
	label: string;
	/** For media options. */
	thumbnailUrl?: string;
	contentType?: string;
	/** What the search finds the file by, besides the label: the file name, alternative texts, captions, and credits. */
	keywords?: string;
	/** Of the original file. */
	url?: string;
	width?: number;
	height?: number;
}

/** For the media library: the files with all words of the search text in the label, or keywords. */
export function filterMedia<TOption extends Option>(
	options: ReadonlyArray<TOption>,
	query: string,
): Array<TOption> {
	const matches = createTextFilter(query);

	return options.filter(({ label, keywords = "" }) => matches(`${label} ${keywords}`));
}

/** For the media picker: the same, but only images. */
export function filterImages(options: ReadonlyArray<Option>, query: string): Array<Option> {
	return filterMedia(
		options.filter((option) => isImage(option.contentType)),
		query,
	);
}
