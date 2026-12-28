import type { Reader } from "./reader.ts";
import type { AnyCollection, AnySingleton, Config, EntryLocale } from "./schema/config.ts";
import { getEntryLocales, getEntryPath, getLocales } from "./schema/translations.ts";

interface PageEntry {
	descriptor: AnyCollection | AnySingleton;
	id?: string;
	data: unknown;
}

/** Published entries and singletons which have a `preview`. */
async function listPages<TConfig extends Config>(
	config: TConfig,
	reader: Reader<TConfig>,
): Promise<Array<PageEntry>> {
	const [singletons, collections] = await Promise.all([
		Promise.all(
			Object.entries(config.singletons).map(async ([name, descriptor]) => {
				const data: unknown = descriptor.preview != null ? await reader.singleton(name) : undefined;

				return data !== undefined ? [{ descriptor, data }] : [];
			}),
		),
		Promise.all(
			Object.entries(config.collections).map(async ([name, descriptor]) => {
				const entries = descriptor.preview != null ? await reader.list(name) : [];

				return entries.map(({ id, data }) => {
					return { descriptor, id, data };
				});
			}),
		),
	]);

	return [...singletons.flat(), ...collections.flat()];
}

/**
 * The public paths of all published entries and singletons, see their `preview` - e.g. for a sitemap - in all locales
 * they are translated to. Collections and singletons without a `preview`, e.g. ones only shown as part of other pages,
 * have none.
 */
export async function getContentPaths<TConfig extends Config>(
	config: TConfig,
	reader: Reader<TConfig>,
): Promise<Array<string>> {
	if (getLocales(config).length > 0) {
		const alternates = await getContentAlternates(config, reader);

		return [...new Set(alternates.flatMap((paths) => Object.values(paths) as Array<string>))];
	}

	const pages = await listPages(config, reader);
	const paths = pages.map(({ descriptor, ...entry }) => getEntryPath(config, descriptor, entry));

	return [...new Set(paths.filter((path) => path != null))];
}

/**
 * Like `getContentPaths()`, but keeps the translations of a page together: one item per entry, with its paths by locale.
 * E.g. for `hreflang` links in a sitemap, if the pages themselves have none.
 */
export async function getContentAlternates<TConfig extends Config>(
	config: TConfig,
	reader: Reader<TConfig>,
): Promise<Array<Partial<Record<EntryLocale<TConfig>, string>>>> {
	const pages = await listPages(config, reader);

	const alternates = pages
		.map(({ descriptor, ...entry }) =>
			Object.fromEntries(
				getEntryLocales(config, descriptor, entry.data).flatMap((locale) => {
					const path = getEntryPath(config, descriptor, entry, locale);

					return path != null ? [[locale, path] as const] : [];
				}),
			),
		)
		.filter((paths) => Object.keys(paths).length > 0);

	return alternates as Array<Partial<Record<EntryLocale<TConfig>, string>>>;
}
