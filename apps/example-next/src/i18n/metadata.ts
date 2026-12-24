import type { Metadata } from "next";

import { getLocalizedPath, localeNames } from "./locales.ts";

/** Adds `hreflang` links to all languages the page is available in. */
export function getAlternates(
	path: string,
	available: ReadonlyArray<string> = localeNames,
): Metadata["alternates"] {
	return {
		languages: Object.fromEntries(
			localeNames
				.filter((locale) => available.includes(locale))
				.map((locale) => [locale, getLocalizedPath(locale, path)]),
		),
	};
}
