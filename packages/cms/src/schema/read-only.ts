import * as v from "valibot";

import type { AnyCollection, AnySingleton } from "./config.ts";
import { type BlockItem, forEachField, mapFields, mapNested } from "./field-tree.ts";
import { type Field, type Fields, type ObjectField, translationsKey } from "./fields.ts";
import { isEqual } from "./is-equal.ts";
import { isRecord } from "./is-record.ts";

/** Whether anything in the entry cannot be edited, see `readOnly()`. */
export function hasReadOnlyFields(descriptor: AnyCollection | AnySingleton): boolean {
	let result = false;

	forEachField(descriptor.storedFields, (field) => {
		result ||= field.readOnly === true;
	});

	return result;
}

/**
 * The dot paths of read-only fields whose value is neither the one before, nor - where there was none - the default. The
 * admin ui does not let editors change these, but requests can have any data.
 *
 * Items of arrays, and blocks, may have been moved, or copied, so these may have the value of any of them.
 */
export function findReadOnlyChanges(
	descriptor: AnyCollection | AnySingleton,
	/** `previous` is `undefined` for a new entry. */
	versions: { data: unknown; previous: unknown },
): Array<string> {
	const changes: Array<string> = [];

	checkFields(descriptor.storedFields, versions.data, [versions.previous], [], changes);

	return changes;
}

type Path = ReadonlyArray<number | string>;

/** `candidates` are all values which the field may have had before - `undefined` if it may be new. */
function checkFields(
	fields: Fields,
	data: unknown,
	candidates: ReadonlyArray<unknown>,
	path: Path,
	changes: Array<string>,
): void {
	if (!isRecord(data)) {
		return;
	}

	/** Not `mapFields()`, which skips fields without a value - but removing one is a change too. */
	for (const [name, field] of Object.entries(fields)) {
		checkValue(
			field,
			data[name],
			candidates.map((candidate) => (isRecord(candidate) ? candidate[name] : undefined)),
			[...path, name],
			changes,
		);
	}
}

function checkValue(
	field: Field,
	value: unknown,
	candidates: ReadonlyArray<unknown>,
	path: Path,
	changes: Array<string>,
): void {
	if (field.readOnly === true) {
		if (!candidates.some((candidate) => isUnchanged(field, value, candidate))) {
			changes.push(path.join("."));
		}

		return;
	}

	if (value == null) {
		return;
	}

	switch (field.kind) {
		case "object": {
			const { fields } = field as ObjectField;

			if (path.at(-1) === translationsKey) {
				checkTranslations(fields, value, candidates, path, changes);
			} else {
				checkFields(fields, value, candidates, path, changes);
			}
			break;
		}

		case "array": {
			const items = [...candidates.filter((item) => Array.isArray(item)).flat(), undefined];

			mapNested(field, value, {
				field(item, itemValue, index) {
					checkValue(item, itemValue, items, [...path, index], changes);

					return itemValue;
				},
				block: ({ item }) => item,
			});
			break;
		}

		default: {
			const previous = candidates.flatMap((candidate) => collectBlocks(field, candidate));

			for (const { kind, type, block, index, data } of collectBlocks(field, value)) {
				if (block != null) {
					checkFields(
						block.storedFields,
						data,
						[...previous.filter((item) => item.type === type).map((item) => item.data), undefined],
						[...path, index, kind === "section" ? "data" : "attrs"],
						changes,
					);
				}
			}
		}
	}
}

/** A new translation may be a copy of another one. */
function checkTranslations(
	fields: Fields,
	value: unknown,
	candidates: ReadonlyArray<unknown>,
	path: Path,
	changes: Array<string>,
): void {
	const previous = candidates.filter((candidate) => isRecord(candidate));
	const all = previous.flatMap((translations) => Object.values(translations));

	mapFields(fields, value, (translation, translationValue, locale) => {
		const own = previous
			.map((translations) => translations[locale])
			.filter((candidate) => candidate != null);

		checkValue(
			translation,
			translationValue,
			own.length > 0 ? own : [...all, undefined],
			[...path, locale],
			changes,
		);

		return translationValue;
	});
}

function collectBlocks(field: Field, value: unknown): Array<BlockItem> {
	const items: Array<BlockItem> = [];

	mapNested(field, value, {
		field: (_field, nested) => nested,
		block(item) {
			items.push(item);

			return item.item;
		},
	});

	return items;
}

function isUnchanged(field: Field, value: unknown, previous: unknown): boolean {
	if (isEqual(value, previous) || (previous == null && isEqual(value, field.defaultValue()))) {
		return true;
	}

	/** Drafts are stored as validated, e.g. trimmed, unlike files which were written by hand. */
	const parsed = v.safeParse(field.schema, previous);

	return parsed.success && isEqual(value, parsed.output);
}
