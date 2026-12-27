import type { AnyCollection, AnySingleton } from "./config.ts";
import { type BlocksField, type Fields, translationsKey } from "./fields.ts";
import { isRecord } from "./is-record.ts";
import { addSectionIds } from "./section-ids.ts";

/** What comments can be about, besides the whole entry. Safe to import in the browser. */

export const maxCommentLength = 2000;

export interface CommentField {
	/** Like the `path` of a `Change`, e.g. `translations.de.title`, or `sections.<id>` for a section. */
	path: string;
	/** E.g. `["Title"]`, or `["Sections", "2. Hero"]`. */
	labels: ReadonlyArray<string>;
	/** Only for translated fields. */
	locale?: string;
}

function getFields(
	fields: Fields,
	data: unknown,
	prefix: string,
	locale?: string,
): Array<CommentField> {
	return Object.entries(fields).flatMap(([name, field]) => {
		const path = `${prefix}${name}`;
		const result: Array<CommentField> = [{ path, labels: [field.label], locale }];
		const value = isRecord(data) ? data[name] : undefined;

		if (field.kind !== "blocks" || !Array.isArray(value)) {
			return result;
		}

		const { blocks } = field as BlocksField;

		for (const [index, section] of value.entries()) {
			if (
				isRecord(section) &&
				typeof section.id === "string" &&
				typeof section.type === "string" &&
				Object.hasOwn(blocks, section.type)
			) {
				result.push({
					path: `${path}.${section.id}`,
					labels: [field.label, `${String(index + 1)}. ${blocks[section.type]!.label}`],
					locale,
				});
			}
		}

		return result;
	});
}

/**
 * The fields of an entry, in all languages it is translated to, and its sections. What a comment is about may be missing
 * later, e.g. when a section was removed.
 */
export function getCommentFields(
	descriptor: AnyCollection | AnySingleton,
	data: unknown,
): Array<CommentField> {
	const entry = addSectionIds(descriptor, data);
	const { translatedFields } = descriptor;
	const translations =
		isRecord(entry) && isRecord(entry[translationsKey]) ? entry[translationsKey] : {};

	return [
		...(translatedFields != null
			? Object.entries(translations).flatMap(([locale, translation]) =>
					isRecord(translation)
						? getFields(translatedFields, translation, `${translationsKey}.${locale}.`, locale)
						: [],
				)
			: []),
		...getFields(descriptor.fields, entry, ""),
	];
}
