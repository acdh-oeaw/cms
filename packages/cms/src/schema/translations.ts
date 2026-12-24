import type { AnyCollection, AnySingleton, Config, LocaleName } from "./config.ts";

/**
 * Helpers for entries which are translated, i.e. of collections, and singletons, with `translatedFields`. Their values
 * are stored by locale, next to those of all other fields, which are stored once:
 *
 *     { "date": "2026-12-01", "translations": { "en-GB": { "title": "…" }, "de-AT": { "title": "…" } } }
 *
 * Safe to import in the browser.
 */

type Descriptor = AnyCollection | AnySingleton;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value != null && !Array.isArray(value);
}

export function isTranslatable(descriptor: Descriptor): boolean {
	return descriptor.translatedFields != null;
}

/** The stored translations - of data which may not have been validated. */
function getTranslations(data: unknown): Record<string, unknown> {
	return isRecord(data) && isRecord(data.translations) ? data.translations : {};
}

/** In the order in which locales are configured. */
export function getLocales<TConfig extends Config>(config: TConfig): Array<LocaleName<TConfig>> {
	return Object.keys(config.locales) as Array<LocaleName<TConfig>>;
}

/** The locales an entry can be shown in: its translations, or all locales if there is nothing to translate. */
export function getEntryLocales(
	config: Config,
	descriptor: Descriptor,
	data: unknown,
): Array<string> {
	const locales = getLocales(config);

	if (!isTranslatable(descriptor)) {
		return locales;
	}

	const translations = getTranslations(data);

	return locales.filter((locale) => isRecord(translations[locale]));
}

/** The values of all fields in one locale - without those of translated fields, if there is no translation. */
export function localize(descriptor: Descriptor, data: unknown, locale: string): unknown {
	if (!isTranslatable(descriptor) || !isRecord(data)) {
		return data;
	}

	const { translations: _, ...shared } = data;
	const translation = getTranslations(data)[locale];

	return isRecord(translation) ? { ...shared, ...translation } : shared;
}

/** The value of a field - for translated fields, in the first locale which has one. */
export function getFieldValue(descriptor: Descriptor, data: unknown, name: string): unknown {
	if (!isRecord(data)) {
		return undefined;
	}

	if (descriptor.translatedFields == null || !Object.hasOwn(descriptor.translatedFields, name)) {
		return data[name];
	}

	const translations = getTranslations(data);

	for (const locale of descriptor.translationLocales) {
		const translation = translations[locale];
		const value = isRecord(translation) ? translation[name] : undefined;

		if (value != null && (typeof value !== "string" || value.trim() !== "")) {
			return value;
		}
	}

	return undefined;
}

/**
 * The public path of an entry, see `preview` - in a locale, if the config has any. `undefined` if the entry has no page,
 * or is not translated.
 */
export function getEntryPath(
	config: Config,
	descriptor: Descriptor,
	entry: { id?: string; data: unknown },
	locale?: string,
): string | undefined {
	const { preview } = descriptor as Pick<AnyCollection, "preview">;

	if (preview == null) {
		return undefined;
	}

	const { id = "", data } = entry;

	if (locale == null) {
		return isTranslatable(descriptor)
			? undefined
			: preview({ id, data: data as never, locale: undefined as never });
	}

	return getEntryLocales(config, descriptor, data).includes(locale)
		? preview({
				id,
				data: localize(descriptor, data, locale) as never,
				locale: locale as never,
			})
		: undefined;
}
