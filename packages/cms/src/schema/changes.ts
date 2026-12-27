import type { AnyCollection, AnySingleton } from "./config.ts";
import {
	type BlocksField,
	type Field,
	type Fields,
	type ObjectField,
	object,
	translationsKey,
} from "./fields.ts";
import { isEqual } from "./is-equal.ts";
import { isRecord } from "./is-record.ts";
import { type RichTextDocument, getVisibleNodes, hasRichTextContent } from "./rich-text.ts";
import { addSectionIds } from "./section-ids.ts";

/** What changed between two versions of an entry, e.g. for reviews. Safe to import in the browser. */

export interface Change {
	/** Unique among the changes of an entry. Sections are identified by their id. */
	path: string;
	/** `moved` if sections are in another order: `before` and `after` are those which are in both versions. */
	type: "added" | "changed" | "moved" | "removed";
	/** Of the field, after those it is nested in. Sections are numbered, e.g. `["Sections", "2. Hero", "Title"]`. */
	labels: ReadonlyArray<string>;
	/** Only for translated fields. */
	locale?: string;
	/** Describes `before` and `after`. An `object` for whole sections, and translations. */
	field: Field;
	before: unknown;
	after: unknown;
}

interface Context {
	changes: Array<Change>;
	labels: ReadonlyArray<string>;
	locale?: string;
	path: string;
}

interface Section {
	id: string;
	type: string;
	data: unknown;
}

function isEmpty(field: Field, value: unknown): boolean {
	if (value == null || value === "") {
		return true;
	}

	if (field.kind === "richText") {
		return (
			isRecord(value) &&
			Array.isArray(value.content) &&
			!hasRichTextContent(value as unknown as RichTextDocument)
		);
	}

	return Array.isArray(value) && value.length === 0;
}

function getSections(value: unknown): Array<Section> {
	return Array.isArray(value)
		? value.filter(
				(item): item is Section =>
					isRecord(item) && typeof item.id === "string" && typeof item.type === "string",
			)
		: [];
}

function compareFields(
	fields: Fields,
	before: Record<string, unknown>,
	after: Record<string, unknown>,
	context: Context,
): void {
	for (const [name, field] of Object.entries(fields)) {
		const path = context.path !== "" ? `${context.path}.${name}` : name;
		const versions = [before[name], after[name]] as const;

		if (name !== translationsKey || field.kind !== "object") {
			compareValue(field, ...versions, {
				...context,
				path,
				labels: [...context.labels, field.label],
			});
			continue;
		}

		/** Changes to translations name the language, instead of how it is stored. */
		const [previous, next] = versions.map((value) => (isRecord(value) ? value : {}));

		for (const [locale, translation] of Object.entries((field as ObjectField).fields)) {
			const isWhole = previous![locale] == null || next![locale] == null;

			compareValue(translation, previous![locale], next![locale], {
				...context,
				path: `${path}.${locale}`,
				labels: isWhole ? [...context.labels, translation.label] : context.labels,
				locale,
			});
		}
	}
}

function compareValue(field: Field, before: unknown, after: unknown, context: Context): void {
	const { changes, labels, locale, path } = context;

	if (isEqual(before, after)) {
		return;
	}

	const add = (type: Change["type"]): void => {
		changes.push({ path, type, labels, locale, field, before, after });
	};

	if (field.kind === "blocks") {
		compareSections(field as BlocksField, getSections(before), getSections(after), context);
		return;
	}

	const wasEmpty = isEmpty(field, before);
	const isNowEmpty = isEmpty(field, after);

	if (wasEmpty || isNowEmpty) {
		/** E.g. an optional field which was left out, and is an empty text now. */
		if (wasEmpty !== isNowEmpty) {
			add(wasEmpty ? "added" : "removed");
		}
		return;
	}

	if (field.kind === "object" && isRecord(before) && isRecord(after)) {
		compareFields((field as ObjectField).fields, before, after, context);
		return;
	}

	if (
		field.kind === "richText" &&
		isEqual(getVisibleNodes(before as RichTextDocument), getVisibleNodes(after as RichTextDocument))
	) {
		return;
	}

	add("changed");
}

function compareSections(
	field: BlocksField,
	before: ReadonlyArray<Section>,
	after: ReadonlyArray<Section>,
	context: Context,
): void {
	const { changes, labels, locale, path } = context;
	const getKey = ({ id, type }: Section): string => `${type}:${id}`;
	const beforeByKey = new Map(before.map((section) => [getKey(section), section]));
	const afterKeys = new Set(after.map(getKey));

	const remaining = [
		before.filter((section) => afterKeys.has(getKey(section))),
		after.filter((section) => beforeByKey.has(getKey(section))),
	] as const;

	if (!isEqual(...(remaining.map((sections) => sections.map(getKey)) as [unknown, unknown]))) {
		const [previous, next] = remaining;
		changes.push({ path, type: "moved", labels, locale, field, before: previous, after: next });
	}

	function compare(section: Section, index: number, type?: "added" | "removed"): void {
		const block = Object.hasOwn(field.blocks, section.type)
			? field.blocks[section.type]
			: undefined;

		/** Not in the config anymore. */
		if (block == null) {
			return;
		}

		const label = `${String(index + 1)}. ${block.label}`;
		const sectionContext = {
			...context,
			path: `${path}.${section.id}`,
			labels: [...labels, label],
		};

		if (type != null) {
			changes.push({
				/** A section can be replaced with one of another type, and the same id. */
				path: `${sectionContext.path}:${type}`,
				type,
				labels: sectionContext.labels,
				locale,
				field: object({ label: block.label, fields: block.storedFields }),
				before: type === "removed" ? section.data : undefined,
				after: type === "added" ? section.data : undefined,
			});
			return;
		}

		const previous = beforeByKey.get(getKey(section))!.data;

		if (isRecord(previous) && isRecord(section.data)) {
			compareFields(block.storedFields, previous, section.data, sectionContext);
		}
	}

	for (const [index, section] of before.entries()) {
		if (!afterKeys.has(getKey(section))) {
			compare(section, index, "removed");
		}
	}

	for (const [index, section] of after.entries()) {
		compare(section, index, beforeByKey.has(getKey(section)) ? undefined : "added");
	}
}

/**
 * Compares two versions field by field, and translations separately for each language. Sections are recognized when they
 * are moved, but items of arrays, and paragraphs of rich text, are part of the value of their field: see `diffItems()`.
 */
export function getChanges(
	descriptor: AnyCollection | AnySingleton,
	versions: { before: unknown; after: unknown },
): Array<Change> {
	const before = addSectionIds(descriptor, versions.before);
	const after = addSectionIds(descriptor, versions.after);
	const changes: Array<Change> = [];

	compareFields(
		descriptor.storedFields,
		isRecord(before) ? before : {},
		isRecord(after) ? after : {},
		{ changes, labels: [], path: "" },
	);

	return changes;
}
