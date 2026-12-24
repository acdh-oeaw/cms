import { defineRouting } from "next-intl/routing";

/** Also imported by the config, and so by the admin ui: this module must not import server-only code. */

const prefixes = { "en-GB": "/en", "de-AT": "/de" } as const;

export const routing = defineRouting({
	locales: ["en-GB", "de-AT"],
	defaultLocale: "en-GB",
	/** Only visible in urls: the `[locale]` segment is the name of the locale. */
	localePrefix: { mode: "always", prefixes },
	/** Would list all languages for every page. See `getAlternates()`, which knows what is translated. */
	alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];

/** For the cms, and links to other languages. */
export const locales: Record<Locale, { label: string }> = {
	"en-GB": { label: "English" },
	"de-AT": { label: "Deutsch" },
};

/**
 * E.g. `/de/news` for `/news`. Instead of `getPathname()` from next-intl, which cannot be imported by the proxy, or route
 * handlers, and so neither by the config of the cms.
 */
export function getLocalizedPath(locale: Locale, path: string): string {
	return `${prefixes[locale]}${path === "/" ? "" : path}`;
}
