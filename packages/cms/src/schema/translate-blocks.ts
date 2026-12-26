import type {
	ArrayField,
	BlocksField,
	Field,
	Fields,
	ObjectField,
	TranslatedBlock,
} from "./fields.ts";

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

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value != null && !Array.isArray(value);
}

/** Returns a copy of `data` - which may not have been validated - with the data of all translated blocks replaced. */
export function mapTranslatedBlocks(
	fields: Fields,
	data: unknown,
	transform: Transform,
	path: Path = [],
): unknown {
	if (!isRecord(data)) {
		return data;
	}

	const result = { ...data };

	for (const [name, field] of Object.entries(fields)) {
		/** Skips all fields without translations. */
		if (field.withLocales != null && result[name] !== undefined) {
			result[name] = mapValue(field, result[name], transform, [...path, name]);
		}
	}

	return result;
}

function mapValue(field: Field, value: unknown, transform: Transform, path: Path): unknown {
	switch (field.kind) {
		case "object": {
			return mapTranslatedBlocks((field as ObjectField).fields, value, transform, path);
		}

		case "array": {
			return Array.isArray(value)
				? value.map((item, index) =>
						mapValue((field as ArrayField).item, item, transform, [...path, index]),
					)
				: value;
		}

		case "blocks": {
			const { blocks } = field as BlocksField;

			return Array.isArray(value)
				? value.map((item: unknown, index) => {
						if (
							!isRecord(item) ||
							typeof item.type !== "string" ||
							!Object.hasOwn(blocks, item.type)
						) {
							return item;
						}

						const block = blocks[item.type]!;
						const blockPath = [...path, index, "data"];
						const data = mapTranslatedBlocks(block.fields, item.data, transform, blockPath);

						return {
							...item,
							data:
								block.translatedFields != null && isRecord(data)
									? transform(block, data, blockPath, typeof item.id === "string" ? item.id : "")
									: data,
						};
					})
				: value;
		}

		default: {
			return value;
		}
	}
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
