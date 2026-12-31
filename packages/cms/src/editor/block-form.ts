import type {
	ArrayField,
	Block,
	BlocksField,
	Field,
	Fields,
	InferFields,
	ObjectField,
	TranslatedBlock,
} from "../schema/fields.ts";
import { createDefaultValue, translationsKey } from "../schema/fields.ts";
import type { RichTextDocument } from "../schema/rich-text.ts";
import { type IssuesByPath, type Path, getIn, setIn, toDotPath } from "./form.ts";
import type { Option } from "./options.ts";

/**
 * The form of a custom block, or a section, without any ui, and for any framework. It hides where the block is stored,
 * and that translated fields are stored by locale, so that the same component can edit all of them.
 */

type AnyBlock = Block | TranslatedBlock;

type Draft<T> = T extends RichTextDocument
	? T
	: T extends ReadonlyArray<infer TItem>
		? Array<Draft<TItem>>
		: T extends object
			? { [TKey in keyof T]?: Draft<T[TKey]> }
			: T;

/** The value of a block while it is edited, when any field can still be missing. Translated fields are in one language. */
export type BlockDraft<TBlock extends AnyBlock = AnyBlock> = Draft<
	InferFields<TBlock["fields"]> &
		(TBlock extends { readonly translatedFields: infer TFields extends Fields }
			? InferFields<TFields>
			: unknown)
>;

/** A file of the media library. */
export interface BlockMedia {
	id: string;
	/** The name of the file. */
	label: string;
	/** Of the original file. */
	url: string;
	contentType?: string;
	/** In pixels, for images - unless they are not known. */
	width?: number;
	height?: number;
}

export interface BlockForm<TBlock extends AnyBlock = AnyBlock> {
	readonly block: TBlock;
	readonly value: BlockDraft<TBlock>;
	/** By path in `value`, e.g. `items.0.label`. Only show them once `showIssues` is set. */
	readonly issues: IssuesByPath;
	readonly showIssues: boolean;
	/** Changes any number of fields at once. In rich text, they are also undone together. */
	update: (getValue: (value: BlockDraft<TBlock>) => BlockDraft<TBlock>) => void;
	/** Changes one field. Removes it, if `value` is `undefined`. */
	setValue: (path: Path, value: unknown) => void;
	/** `undefined` if there is no such file, e.g. because none was chosen yet. */
	getMedia: (id: string | undefined) => BlockMedia | undefined;

	/** The language of the translated fields, if there are any. */
	readonly locale: string | undefined;
	/** Whether the block has translated fields, but none in this language, so there is nothing to edit yet. */
	readonly isTranslationMissing: boolean;
	addTranslation: () => void;
	/** Where the field at `path` is in the data of the form around the block. */
	getFieldPath: (path: Path) => Path;
}

function toRecord(value: unknown): Record<string, unknown> {
	return value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function isTranslatedField(block: AnyBlock, path: Path): boolean {
	return (
		block.translatedFields != null &&
		path[0] != null &&
		Object.hasOwn(block.translatedFields, path[0])
	);
}

export function createBlockForm<TBlock extends AnyBlock>(params: {
	block: TBlock;
	/** As stored. */
	data: unknown;
	/** The current data, if it can change before `data` does, e.g. with two updates in a row. */
	getLatestData?: () => unknown;
	onChange: (data: unknown) => void;
	/** Where `data` is in the form around the block. A block in rich text is a form of its own. */
	path?: Path;
	/** What is edited, in an entry with translations. */
	locale?: string;
	/** Of the form around the block. */
	issues: IssuesByPath;
	showIssues: boolean;
	media: ReadonlyArray<Option>;
}): BlockForm<TBlock> {
	const {
		block,
		data,
		getLatestData = () => data,
		onChange,
		path: dataPath = [],
		issues,
		showIssues,
		media,
	} = params;
	const locale = block.translatedFields != null ? params.locale : undefined;
	const translationPath = locale != null ? [translationsKey, locale] : undefined;

	function toValue(stored: unknown): BlockDraft<TBlock> {
		if (block.translatedFields == null) {
			return stored as BlockDraft<TBlock>;
		}

		const { [translationsKey]: _translations, ...shared } = toRecord(stored);

		return {
			...shared,
			...(translationPath != null ? toRecord(getIn(stored, translationPath)) : {}),
		} as BlockDraft<TBlock>;
	}

	function toData(stored: unknown, value: BlockDraft<TBlock>): unknown {
		if (block.translatedFields == null) {
			return value;
		}

		const fields = Object.entries(toRecord(value));
		const isTranslated = ([name]: [string, unknown]): boolean => isTranslatedField(block, [name]);
		const next = {
			...Object.fromEntries(fields.filter((field) => !isTranslated(field))),
			[translationsKey]: toRecord(stored)[translationsKey] ?? {},
		};

		/** An incomplete translation would not be valid, so it is only added with `addTranslation()`. */
		return translationPath != null && getIn(stored, translationPath) != null
			? setIn(next, translationPath, Object.fromEntries(fields.filter(isTranslated)))
			: next;
	}

	function getFieldPath(path: Path): Path {
		return translationPath != null && isTranslatedField(block, path)
			? [...dataPath, ...translationPath, ...path]
			: [...dataPath, ...path];
	}

	function getIssues(): IssuesByPath {
		if (dataPath.length === 0 && translationPath == null) {
			return issues;
		}

		const prefix = dataPath.length > 0 ? `${toDotPath(dataPath)}.` : "";
		const translationPrefix =
			translationPath != null ? `${toDotPath(translationPath)}.` : undefined;

		return new Map(
			Array.from(issues)
				.filter(([path]) => path.startsWith(prefix))
				.map(([path, reasons]) => {
					const key = path.slice(prefix.length);

					return [
						translationPrefix != null && key.startsWith(translationPrefix)
							? key.slice(translationPrefix.length)
							: key,
						reasons,
					] as const;
				}),
		);
	}

	const update: BlockForm<TBlock>["update"] = (getValue) => {
		const latest = getLatestData();

		onChange(toData(latest, getValue(toValue(latest))));
	};

	return {
		block,
		value: toValue(data),
		issues: getIssues(),
		showIssues,
		update,

		setValue(path, value) {
			update((current) => setIn(current, path, value) as BlockDraft<TBlock>);
		},

		getMedia(id) {
			const option = id != null && id !== "" ? media.find((item) => item.id === id) : undefined;

			if (option?.url == null) {
				return undefined;
			}

			const { label, url, contentType, width, height } = option;

			return { id: option.id, label, url, contentType, width, height };
		},

		locale,
		isTranslationMissing: translationPath != null && getIn(data, translationPath) == null,

		addTranslation() {
			if (translationPath != null) {
				onChange(
					setIn(getLatestData(), translationPath, createDefaultValue(block.translatedFields!)),
				);
			}
		},

		getFieldPath,
	};
}

function getFieldNames({ fields, translatedFields }: AnyBlock): string {
	return JSON.stringify([Object.keys(fields), Object.keys(translatedFields ?? {})]);
}

/**
 * Checks that a component is used for the block it was made for, which also is what its types rely on. Blocks are compared
 * by their fields, since the ones in the config are copies.
 */
export function expectBlock<TBlock extends AnyBlock>(
	form: BlockForm,
	block: TBlock | undefined,
): BlockForm<TBlock> {
	if (block != null && getFieldNames(form.block) !== getFieldNames(block)) {
		throw new Error(
			`This component is for the block "${block.label}", but is used for "${form.block.label}".`,
		);
	}

	return form as unknown as BlockForm<TBlock>;
}

function isFieldOfKind<TField extends Field>(
	field: Field | undefined,
	kind: TField["kind"],
): field is TField {
	return field?.kind === kind;
}

/** The field at `path` in the value of a block, including the items of arrays, or `undefined` if there is none. */
export function getBlockField(block: AnyBlock, value: unknown, path: Path): Field | undefined {
	return getField({ ...block.fields, ...block.translatedFields }, value, path);
}

function getField(allFields: Fields, value: unknown, path: Path): Field | undefined {
	let fields: Fields | undefined = allFields;
	let field: Field | undefined;

	for (const [index, key] of path.entries()) {
		if (fields != null) {
			field = Object.hasOwn(fields, key) ? fields[key] : undefined;
		} else if (isFieldOfKind<ArrayField>(field, "array") && typeof key === "number") {
			field = field.item;
		} else if (isFieldOfKind<BlocksField>(field, "blocks") && typeof key === "number") {
			/** Sections are stored as `{ id, type, data }`, so the next key is `data`. */
			const type = getIn(value, [...path.slice(0, index + 1), "type"]);
			const section: AnyBlock | undefined =
				typeof type === "string" && Object.hasOwn(field.blocks, type)
					? field.blocks[type]
					: undefined;

			return section != null && path[index + 1] === "data"
				? getField(
						section.storedFields,
						getIn(value, path.slice(0, index + 2)),
						path.slice(index + 2),
					)
				: undefined;
		} else {
			return undefined;
		}

		if (field == null) {
			return undefined;
		}

		fields = isFieldOfKind<ObjectField>(field, "object") ? field.fields : undefined;
	}

	return field;
}
