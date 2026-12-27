import { mapFields, mapNested } from "./field-tree.ts";
import type { Field, Fields, TranslatedBlock } from "./fields.ts";
import { isRecord } from "./is-record.ts";

/**
 * Blocks with translated fields, inside of fields which are not translated, e.g. the sections of a page. Separate from
 * `translations.ts`, since the config depends on it. Safe to import in the browser.
 */

export type BlockData = Record<string, unknown> & { translations?: Record<string, unknown> };

type Path = Array<number | string>;

type Transform = (
	block: TranslatedBlock,
	data: BlockData,
	path: Path,
	/** Empty for sections without an id, see `addSectionIds`. */
	id: string,
) => Record<string, unknown>;

/** Returns a copy of `data` - which may not have been validated - with the data of all translated blocks replaced. */
export function mapTranslatedBlocks(
	fields: Fields,
	data: unknown,
	transform: Transform,
	path: Path = [],
): unknown {
	return mapFields(fields, data, (field, value, name) =>
		mapValue(field, value, transform, [...path, name]),
	);
}

function mapValue(field: Field, value: unknown, transform: Transform, path: Path): unknown {
	/** Skips all fields without translations. */
	if (field.withLocales == null) {
		return value;
	}

	return mapNested(field, value, {
		field: (nested, nestedValue, key) => mapValue(nested, nestedValue, transform, [...path, key]),
		block({ block, index, item, data }) {
			if (block == null) {
				return item;
			}

			const blockPath = [...path, index, "data"];
			const mapped = mapTranslatedBlocks(block.fields, data, transform, blockPath);

			return {
				...item,
				data:
					block.translatedFields != null && isRecord(mapped)
						? transform(block, mapped, blockPath, typeof item.id === "string" ? item.id : "")
						: mapped,
			};
		},
	});
}

/** The paths of translations which the entry has, but a block in it has not. */
export function findMissingBlockTranslations(fields: Fields, data: unknown): Array<Path> {
	const missing: Array<Path> = [];
	const translations = isRecord(data) && isRecord(data.translations) ? data.translations : {};
	const locales = Object.keys(translations).filter((locale) => translations[locale] != null);

	mapTranslatedBlocks(fields, data, (_block, blockData, path) => {
		for (const locale of locales) {
			if (blockData.translations?.[locale] == null) {
				missing.push([...path, "translations", locale]);
			}
		}

		return blockData;
	});

	return missing;
}
