import type { AnyCollection, AnySingleton } from "./config.ts";
import type { TranslatedBlock } from "./fields.ts";
import { type BlockData, mapTranslatedBlocks } from "./translate-blocks.ts";

/**
 * Publishing an entry in one language, while changes to the others stay in the draft. Safe to import in the browser,
 * which tells editors what else is published.
 */

type Translations = Record<string, unknown>;

interface Section {
	block: TranslatedBlock;
	path: string;
	shared: Record<string, unknown>;
	translations: Translations;
}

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

function getSections(descriptor: AnyCollection | AnySingleton, data: unknown): Array<Section> {
	const sections: Array<Section> = [];

	mapTranslatedBlocks(descriptor.fields, data, (block, blockData, path) => {
		const { translations = {}, ...shared } = blockData;
		sections.push({ block, path: path.join("."), shared, translations });

		return blockData;
	});

	return sections;
}

/**
 * Finds the published version of sections. Sections have no id, and may have been moved, so they are recognized by what
 * did not change. Those which are not recognized with certainty are left out, i.e. treated as new.
 */
function matchSections(
	sections: ReadonlyArray<Section>,
	published: ReadonlyArray<Section>,
	locale: string,
	otherLocales: ReadonlyArray<string>,
): Map<string, Section> {
	const matches = new Map<string, Section>();
	const remaining = new Set(published);
	const hasSameStructure =
		sections.length === published.length &&
		sections.every(({ block, path }, index) => {
			return block === published[index]!.block && path === published[index]!.path;
		});

	const match = (
		isMatch: (section: Section, candidate: Section) => boolean,
		options: { isAmbiguityAllowed?: boolean } = {},
	): void => {
		const open = sections.filter(({ path }) => !matches.has(path));
		const candidates = open.map((section) =>
			[...remaining].filter((item) => item.block === section.block && isMatch(section, item)),
		);

		open.forEach((section, index) => {
			const available = candidates[index]!.filter((item) => remaining.has(item));
			const isUnique =
				candidates[index]!.length === 1 &&
				candidates.filter((items) => items.includes(candidates[index]![0]!)).length === 1;
			const candidate =
				available.find(({ path }) => path === section.path) ??
				(isUnique || options.isAmbiguityAllowed === true ? available[0] : undefined);

			if (candidate != null) {
				matches.set(section.path, candidate);
				remaining.delete(candidate);
			}
		});
	};

	/** Any of them will do, since the texts in the other languages are the same. */
	match((a, b) => isEqual(pick(a.translations, otherLocales), pick(b.translations, otherLocales)), {
		isAmbiguityAllowed: true,
	});
	match(
		(a, b) =>
			a.translations[locale] != null && isEqual(a.translations[locale], b.translations[locale]),
	);
	match((a, b) => Object.keys(a.shared).length > 0 && isEqual(a.shared, b.shared));

	if (hasSameStructure) {
		match((a, b) => a.path === b.path);
	}

	return matches;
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
	const { data, published, locale } = params;

	const publishedTranslations = getTranslations(published);
	const otherLocales = Object.keys(publishedTranslations).filter(
		(name) => name !== locale && publishedTranslations[name] != null,
	);
	const matches = matchSections(
		getSections(descriptor, data),
		getSections(descriptor, published),
		locale,
		otherLocales,
	);

	let hasNewSections = false;

	const entry = mapTranslatedBlocks(descriptor.fields, data, (_block, blockData, path) => {
		const translations = blockData.translations ?? {};
		const match = matches.get(path.join("."));

		hasNewSections ||= match == null && otherLocales.length > 0;

		return {
			...blockData,
			translations: {
				...pick(match?.translations ?? translations, otherLocales),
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
