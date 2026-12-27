import type { AnyCollection, AnySingleton } from "./config.ts";
import { mapFields, mapNested } from "./field-tree.ts";
import { type Field, type Fields, translationsKey } from "./fields.ts";

/**
 * Sections, i.e. the items of `blocks` fields, have an id, which they keep when they are moved, or edited. The admin ui
 * adds a random one to new sections. Files written by hand may leave them out. Safe to import in the browser.
 */

/** Returns the id a section should have. Sections of different languages, i.e. scopes, may have the same ids. */
type GetId = (id: string | undefined, scope: string) => string;

function mapEntry(fields: Fields, data: unknown, getId: GetId, scope: string): unknown {
	return mapFields(fields, data, (field, value, name) =>
		mapValue(field, value, getId, scope, name),
	);
}

function mapValue(
	field: Field,
	value: unknown,
	getId: GetId,
	scope: string,
	name?: number | string,
): unknown {
	const isTranslations = name === translationsKey && field.kind === "object";

	return mapNested(field, value, {
		field: (nested, nestedValue, key) =>
			mapValue(nested, nestedValue, getId, isTranslations ? String(key) : scope, key),
		block({ kind, block, item, data }) {
			const mapData = (): unknown =>
				block != null ? mapEntry(block.storedFields, data, getId, scope) : data;

			/** Blocks in rich text have no id, but may have sections. */
			if (kind === "node") {
				return { ...item, attrs: mapData() };
			}

			const { id, data: _, ...rest } = item;

			/** Its own id comes before those of the sections in it. */
			return {
				id: getId(typeof id === "string" && id !== "" ? id : undefined, scope),
				...rest,
				data: mapData(),
			};
		},
	});
}

/** Short, since it is only unique in an entry. `crypto.randomUUID()` is not available without https. */
export function createSectionId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(5)), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
}

/**
 * Adds an id to all sections of an entry which have none, or the same one as a section before them. Always the same ids
 * for the same data, so that sections of a draft are recognized in the published version it is based on, even if that has
 * no ids.
 */
export function addSectionIds(descriptor: AnyCollection | AnySingleton, data: unknown): unknown {
	const existing = new Set<string>();

	mapEntry(
		descriptor.storedFields,
		data,
		(id = "") => {
			existing.add(id);

			return id;
		},
		"",
	);

	const used = new Map<string, Set<string>>();

	return mapEntry(
		descriptor.storedFields,
		data,
		(id, scope) => {
			const ids = used.get(scope) ?? new Set();
			let result = id;

			for (let count = ids.size + 1; result == null || ids.has(result); count += 1) {
				const candidate = `section-${String(count)}`;
				result = existing.has(candidate) ? undefined : candidate;
			}

			used.set(scope, ids.add(result));

			return result;
		},
		"",
	);
}

/** For a copy of an item: all sections in it are new ones. */
export function renewSectionIds(field: Field, value: unknown): unknown {
	return mapValue(field, value, createSectionId, "");
}
