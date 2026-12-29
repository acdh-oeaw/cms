import { isImage } from "../shared/content-types.ts";

/** An option of a select, combo box, or media picker. */
export interface Option {
	id: string;
	label: string;
	/** For media options. */
	thumbnailUrl?: string;
	contentType?: string;
}

/** For the media picker: the images whose title contains the search text. */
export function filterImages(options: ReadonlyArray<Option>, query: string): Array<Option> {
	const text = query.trim().toLowerCase();

	return options.filter(
		(option) => isImage(option.contentType) && option.label.toLowerCase().includes(text),
	);
}
