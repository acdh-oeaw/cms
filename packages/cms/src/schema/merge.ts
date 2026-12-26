import type { AnyCollection, AnySingleton } from "./config.ts";
import {
	type BlocksField,
	type Field,
	type Fields,
	type ObjectField,
	translationsKey,
} from "./fields.ts";
import { isEqual } from "./is-equal.ts";
import { addSectionIds } from "./section-ids.ts";

/**
 * Merges changes two people made to the same version of an entry, e.g. to different languages. Safe to import in the
 * browser.
 */

/** A field which both changed. */
export interface MergeConflict {
	label: string;
	locale?: string;
}

export interface MergeResult {
	/** With the value of `mine` for fields which both changed. */
	data: unknown;
	conflicts: Array<MergeConflict>;
}

interface Versions {
	base: unknown;
	mine: unknown;
	theirs: unknown;
}

interface Context {
	conflicts: Array<MergeConflict>;
	locale?: string;
}

type Section = Record<string, unknown> & { id: string; type: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value != null && !Array.isArray(value);
}

function isSection(value: unknown): value is Section {
	return isRecord(value) && typeof value.id === "string" && typeof value.type === "string";
}

function mergeFields(
	fields: Fields,
	versions: Record<keyof Versions, Record<string, unknown>>,
	context: Context,
	isTranslations = false,
): Record<string, unknown> {
	const { base, mine, theirs } = versions;
	const result = { ...mine };

	for (const [name, field] of Object.entries(fields)) {
		const value = mergeValue(
			field,
			{ base: base[name], mine: mine[name], theirs: theirs[name] },
			isTranslations ? { ...context, locale: name } : context,
			name === translationsKey,
		);

		/** Optional fields without a value are left out. */
		if (value === undefined) {
			// oxlint-disable-next-line typescript/no-dynamic-delete
			delete result[name];
		} else {
			result[name] = value;
		}
	}

	return result;
}

function mergeValue(
	field: Field,
	versions: Versions,
	context: Context,
	isTranslations = false,
): unknown {
	const { base, mine, theirs } = versions;

	if (isEqual(mine, theirs) || isEqual(base, theirs)) {
		return mine;
	}

	if (isEqual(base, mine)) {
		return theirs;
	}

	if (field.kind === "object" && isRecord(base) && isRecord(mine) && isRecord(theirs)) {
		return mergeFields(
			(field as ObjectField).fields,
			{ base, mine, theirs },
			context,
			isTranslations,
		);
	}

	if (
		field.kind === "blocks" &&
		[base, mine, theirs].every((value) => Array.isArray(value) && value.every(isSection))
	) {
		const sections = mergeSections(
			field as BlocksField,
			{
				base: base as Array<Section>,
				mine: mine as Array<Section>,
				theirs: theirs as Array<Section>,
			},
			context,
		);

		if (sections != null) {
			return sections;
		}
	}

	/** Items of arrays, and paragraphs of rich text, cannot be told apart, so these are only merged as a whole. */
	context.conflicts.push({ label: field.label, locale: context.locale });

	return mine;
}

/** `undefined` if both added, moved, or removed sections, or one removed a section which the other one changed. */
function mergeSections(
	field: BlocksField,
	versions: Record<keyof Versions, ReadonlyArray<Section>>,
	context: Context,
): Array<Section> | undefined {
	const getIds = (sections: ReadonlyArray<Section>): Array<string> => sections.map(({ id }) => id);
	const ids = {
		base: getIds(versions.base),
		mine: getIds(versions.mine),
		theirs: getIds(versions.theirs),
	};

	if (
		!isEqual(ids.mine, ids.theirs) &&
		!isEqual(ids.base, ids.mine) &&
		!isEqual(ids.base, ids.theirs)
	) {
		return undefined;
	}

	const merged = isEqual(ids.base, ids.mine) ? ids.theirs : ids.mine;
	const find = (version: keyof Versions, id: string): Section | undefined =>
		versions[version].find((section) => section.id === id);

	for (const base of versions.base) {
		const isRemoved = !merged.includes(base.id);
		const remaining = find("mine", base.id) ?? find("theirs", base.id);

		if (isRemoved && remaining != null && !isEqual(base, remaining)) {
			return undefined;
		}
	}

	const result: Array<Section> = [];

	for (const id of merged) {
		const base = find("base", id);
		const mine = find("mine", id);
		const theirs = find("theirs", id);

		/** Only one of them has it, or both added one with the same generated id. */
		if (base == null || mine == null || theirs == null) {
			if (mine != null && theirs != null && !isEqual(mine, theirs)) {
				return undefined;
			}

			result.push((mine ?? theirs)!);
			continue;
		}

		const block = Object.hasOwn(field.blocks, mine.type) ? field.blocks[mine.type] : undefined;

		if (
			block == null ||
			base.type !== mine.type ||
			theirs.type !== mine.type ||
			!isRecord(base.data) ||
			!isRecord(mine.data) ||
			!isRecord(theirs.data)
		) {
			return undefined;
		}

		result.push({
			...mine,
			data: mergeFields(
				block.storedFields,
				{ base: base.data, mine: mine.data, theirs: theirs.data },
				context,
			),
		});
	}

	return result;
}

/** Merges field by field, and translations separately for each language. */
export function mergeChanges(
	descriptor: AnyCollection | AnySingleton,
	versions: Versions,
): MergeResult {
	const base = addSectionIds(descriptor, versions.base);
	const mine = addSectionIds(descriptor, versions.mine);
	const theirs = addSectionIds(descriptor, versions.theirs);
	const conflicts: Array<MergeConflict> = [];

	if (!isRecord(base) || !isRecord(mine) || !isRecord(theirs)) {
		return {
			data: mine,
			conflicts: isEqual(mine, theirs) ? [] : [{ label: descriptor.label }],
		};
	}

	return {
		data: mergeFields(descriptor.storedFields, { base, mine, theirs }, { conflicts }),
		conflicts,
	};
}
