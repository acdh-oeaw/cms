import { notFound } from "next/navigation";
import { lang } from "next/root-params";

import { type Locale, getLocaleByPrefix } from "./locales.ts";

/**
 * The locale of the current page, from its url. Can be called in any server component below `[lang]`, also with
 * `"use cache"`: the locale is then part of the cache key. Not available in route handlers.
 */
export async function getLocale(): Promise<Locale> {
	const locale = getLocaleByPrefix(await lang());

	/** E.g. for `/other/news`. */
	if (locale == null) {
		notFound();
	}

	return locale;
}
