/** Also imported by the config, and so by the admin ui: this module must not import server-only code. */

export const locales = { "en-GB": { label: "English" }, "de-AT": { label: "Deutsch" } };

export type Locale = keyof typeof locales;

export const localeNames = Object.keys(locales) as Array<Locale>;

export const defaultLocale: Locale = "en-GB";

/** The first segment of all urls of the site, which is shorter than the name of the locale. */
export const prefixes: Record<Locale, string> = { "en-GB": "en", "de-AT": "de" };

export function getLocaleByPrefix(prefix: string | undefined): Locale | undefined {
	return localeNames.find((locale) => prefixes[locale] === prefix);
}

/** E.g. `/de/news` for `/news`. */
export function getLocalizedPath(locale: Locale, path: string): string {
	return `/${prefixes[locale]}${path === "/" ? "" : path}`;
}
