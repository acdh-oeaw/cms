import type { AnyCollection, AnySingleton } from "../schema/config.ts";
import type { Fields } from "../schema/fields.ts";

export interface LayoutFields {
	/** The translated fields, or all fields if the entry is not translated. */
	readonly own: Fields;
	/** The fields which are the same in all languages. Empty if the entry is not translated. */
	readonly shared: Fields;
}

export interface EntryLayout {
	readonly main: LayoutFields;
	/** Shown next to `main`, or below it if there is no space. Only with a `contentField`, and if there are other fields. */
	readonly side?: LayoutFields;
}

/** Where the fields of an entry are shown: with a `contentField`, next to it, except for the one the id is derived from. */
export function getEntryLayout(descriptor: AnyCollection | AnySingleton): EntryLayout {
	const { contentField, fields, translatedFields } = descriptor;
	const all: LayoutFields =
		translatedFields != null
			? { own: translatedFields, shared: fields }
			: { own: fields, shared: {} };

	if (contentField == null) {
		return { main: all };
	}

	/** In this order, i.e. the title is above the content. */
	const names =
		descriptor.kind === "collection" ? [descriptor.slug.from, contentField] : [contentField];
	const side = { own: omit(all.own, names), shared: omit(all.shared, names) };
	const hasSide = Object.keys(side.own).length > 0 || Object.keys(side.shared).length > 0;

	return {
		main: { own: pick(all.own, names), shared: pick(all.shared, names) },
		...(hasSide && { side }),
	};
}

function pick(fields: Fields, names: ReadonlyArray<string>): Fields {
	return Object.fromEntries(
		names.filter((name) => Object.hasOwn(fields, name)).map((name) => [name, fields[name]!]),
	);
}

function omit(fields: Fields, names: ReadonlyArray<string>): Fields {
	return Object.fromEntries(Object.entries(fields).filter(([name]) => !names.includes(name)));
}
