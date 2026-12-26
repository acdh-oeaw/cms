import type { AnyCollection, AnySingleton } from "./config.ts";
import {
	type ArrayField,
	type Block,
	type BlocksField,
	type Field,
	type Fields,
	type ObjectField,
	type TranslatedBlock,
	translationsKey,
} from "./fields.ts";
import type { RichTextField } from "./rich-text.ts";

/**
 * Sections, i.e. the items of `blocks` fields, have an id, which they keep when they are moved, or edited. The admin ui
 * adds a random one to new sections. Files written by hand may leave them out. Safe to import in the browser.
 */

/** Returns the id a section should have. Sections of different languages, i.e. scopes, may have the same ids. */
type GetId = (id: string | undefined, scope: string) => string;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value != null && !Array.isArray(value);
}

function mapFields(fields: Fields, data: unknown, getId: GetId, scope: string): unknown {
	if (!isRecord(data)) {
		return data;
	}

	const result = { ...data };

	for (const [name, field] of Object.entries(fields)) {
		if (result[name] == null) {
			continue;
		}

		if (name === translationsKey && field.kind === "object" && isRecord(result[name])) {
			const translations = { ...result[name] };

			for (const [locale, translation] of Object.entries((field as ObjectField).fields)) {
				if (translations[locale] != null) {
					translations[locale] = mapValue(translation, translations[locale], getId, locale);
				}
			}

			result[name] = translations;
		} else {
			result[name] = mapValue(field, result[name], getId, scope);
		}
	}

	return result;
}

function mapValue(field: Field, value: unknown, getId: GetId, scope: string): unknown {
	switch (field.kind) {
		case "object": {
			return mapFields((field as ObjectField).fields, value, getId, scope);
		}

		case "array": {
			return Array.isArray(value)
				? value.map((item) => mapValue((field as ArrayField).item, item, getId, scope))
				: value;
		}

		case "blocks": {
			return Array.isArray(value)
				? value.map((item) => mapSection((field as BlocksField).blocks, item, getId, scope))
				: value;
		}

		case "richText": {
			const { blocks, inlineBlocks } = field as RichTextField;

			return mapNode({ ...blocks, ...inlineBlocks }, value, getId, scope);
		}

		default: {
			return value;
		}
	}
}

function mapSection(
	blocks: Readonly<Record<string, Block | TranslatedBlock>>,
	item: unknown,
	getId: GetId,
	scope: string,
): unknown {
	if (!isRecord(item) || typeof item.type !== "string") {
		return item;
	}

	const { id, data, ...rest } = item;
	const block = Object.hasOwn(blocks, item.type) ? blocks[item.type] : undefined;

	return {
		id: getId(typeof id === "string" && id !== "" ? id : undefined, scope),
		...rest,
		data: block != null ? mapFields(block.storedFields, data, getId, scope) : data,
	};
}

/** Blocks in rich text have no id, but may have sections. */
function mapNode(
	blocks: Readonly<Record<string, Block>>,
	node: unknown,
	getId: GetId,
	scope: string,
): unknown {
	if (!isRecord(node)) {
		return node;
	}

	if (typeof node.type === "string" && Object.hasOwn(blocks, node.type)) {
		return {
			...node,
			attrs: mapFields(blocks[node.type]!.storedFields, node.attrs, getId, scope),
		};
	}

	return Array.isArray(node.content)
		? { ...node, content: node.content.map((child) => mapNode(blocks, child, getId, scope)) }
		: node;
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

	mapFields(
		descriptor.storedFields,
		data,
		(id = "") => {
			existing.add(id);

			return id;
		},
		"",
	);

	const used = new Map<string, Set<string>>();

	return mapFields(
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
