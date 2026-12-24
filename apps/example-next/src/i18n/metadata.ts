import type { Metadata } from "next";

import { getLocalizedPath, routing } from "./routing.ts";

/** Adds `hreflang` links to all languages the page is available in. */
export function getAlternates(
	path: string,
	available: ReadonlyArray<string> = routing.locales,
): Metadata["alternates"] {
	return {
		languages: Object.fromEntries(
			routing.locales
				.filter((locale) => available.includes(locale))
				.map((locale) => [locale, getLocalizedPath(locale, path)]),
		),
	};
}
