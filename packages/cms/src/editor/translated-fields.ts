import type { Locales } from "../schema/config.ts";
import type { Field } from "../schema/fields.ts";
import type { Path } from "./form.ts";

/** To translate a field from another language. */

/** Whether nothing was entered yet, e.g. in a rich text field. */
export function isEmptyValue(field: Field, value: unknown): boolean {
	return (
		value == null || value === "" || JSON.stringify(value) === JSON.stringify(field.defaultValue())
	);
}

/** The same field in another language. Paths of translated fields end with the locale, and the name of the field. */
export function getTranslationPath(path: Path, locale: string): Path {
	return [...path.slice(0, -2), locale, path.at(-1)!];
}

export interface TranslationSource {
	id: string;
	label: string;
	/** Pass it to `copyField()` of the editor. */
	path: Path;
}

/** The languages which a translated field can be copied from, i.e. where it is not empty. */
export function getTranslationSources(
	{ field, path, getValue }: { field: Field; path: Path; getValue: (path: Path) => unknown },
	locales: Locales,
): Array<TranslationSource> {
	if (field.readOnly === true) {
		return [];
	}

	return Object.entries(locales).flatMap(([id, { label }]) => {
		const source = getTranslationPath(path, id);

		return id !== path.at(-2) && !isEmptyValue(field, getValue(source))
			? [{ id, label, path: source }]
			: [];
	});
}
