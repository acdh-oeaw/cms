import { numberBlocks } from "@acdh-oeaw/cms/schema";

import { footnote } from "../../shared/cms/config.ts";

/** Numbers footnotes across everything which is passed, e.g. all sections of a page. */
export function numberFootnotes<TValue>(value: TValue) {
	const { value: content, blocks: footnotes } = numberBlocks(value, { footnote });

	return { content, footnotes };
}
