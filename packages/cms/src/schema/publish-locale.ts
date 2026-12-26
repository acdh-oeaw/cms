import type { AnyCollection, AnySingleton } from "./config.ts";
import { addSectionIds } from "./section-ids.ts";
import { type BlockData, mapTranslatedBlocks } from "./translate-blocks.ts";

/**
 * Publishing an entry in one language, while changes to the others stay in the draft. Safe to import in the browser,
 * which tells editors what else is published.
 */

type Translations = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value != null && !Array.isArray(value);
}

/** Ignores the order of keys, and whether optional values are missing, or `undefined`. */
function isEqual(a: unknown, b: unknown): boolean {
	if (Array.isArray(a) && Array.isArray(b)) {
		return a.length === b.length && a.every((item, index) => isEqual(item, b[index]));
	}

	if (isRecord(a) && isRecord(b)) {
		return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
			isEqual(a[key], b[key]),
		);
	}

	return Object.is(a, b);
}

function omit(record: Translations, key: string): Translations {
	const { [key]: _, ...rest } = record;

	return rest;
}

function pick(record: Translations, keys: ReadonlyArray<string>): Translations {
	return Object.fromEntries(
		keys.filter((key) => record[key] != null).map((key) => [key, record[key]]),
	);
}

function getTranslations(data: unknown): Translations {
	return isRecord(data) && isRecord(data.translations) ? data.translations : {};
}

/** The published translations of sections by id. */
function getSectionTranslations(
	descriptor: AnyCollection | AnySingleton,
	data: unknown,
): Map<string, Translations> {
	const sections = new Map<string, Translations>();

	mapTranslatedBlocks(descriptor.fields, data, (_block, blockData, _path, id) => {
		sections.set(id, blockData.translations ?? {});

		return blockData;
	});

	return sections;
}

export interface LocaleVersion {
	/** The published version, with the translation to one locale, and everything which is not translated, from the draft. */
	data: unknown;
	/** Labels of the fields for all languages which change too. */
	sharedChanges: Array<string>;
	/** Whether there are sections which are published in the other languages too, since they are not published yet. */
	hasNewSections: boolean;
}

export function getLocaleVersion(
	descriptor: AnyCollection | AnySingleton,
	params: {
		data: unknown;
		/** `undefined` for entries which are not published yet. */
		published: unknown;
		locale: string;
	},
): LocaleVersion {
	const { locale } = params;
	const data = addSectionIds(descriptor, params.data);
	const published = addSectionIds(descriptor, params.published);

	const publishedTranslations = getTranslations(published);
	const otherLocales = Object.keys(publishedTranslations).filter(
		(name) => name !== locale && publishedTranslations[name] != null,
	);
	const sections = getSectionTranslations(descriptor, published);

	let hasNewSections = false;

	const entry = mapTranslatedBlocks(descriptor.fields, data, (_block, blockData, _path, id) => {
		const translations = blockData.translations ?? {};
		const match = sections.get(id);

		hasNewSections ||= match == null && otherLocales.length > 0;

		return {
			...blockData,
			translations: {
				...pick(match ?? translations, otherLocales),
				...pick(translations, [locale]),
			},
		};
	}) as Record<string, unknown>;

	const version = {
		...entry,
		translations: {
			...pick(publishedTranslations, otherLocales),
			...pick(getTranslations(data), [locale]),
		},
	};

	/** Without the texts in the locale, which are expected to change. */
	const getShared = (value: unknown): Record<string, unknown> =>
		(mapTranslatedBlocks(descriptor.fields, value, (_block, blockData: BlockData) => {
			return { ...blockData, translations: omit(blockData.translations ?? {}, locale) };
		}) ?? {}) as Record<string, unknown>;

	const before = getShared(published);
	const after = getShared(version);

	return {
		data: version,
		sharedChanges:
			otherLocales.length > 0
				? Object.entries(descriptor.fields)
						.filter(([name]) => !isEqual(before[name], after[name]))
						.map(([, { label }]) => label)
				: [],
		hasNewSections,
	};
}
