import type {
	ArrayField,
	Block,
	BlocksField,
	Field,
	Fields,
	InferFields,
	ObjectField,
} from "../schema/fields.ts";
import type { RichTextDocument } from "../schema/rich-text.ts";
import { type IssuesByPath, type Path, getIn, setIn } from "./form.ts";
import type { Option } from "./options.ts";

/**
 * The form of a custom block, without any ui, and for any framework. It does not know where the block is stored: it gets
 * the value, and reports a new one.
 */

type Draft<T> = T extends RichTextDocument
	? T
	: T extends ReadonlyArray<infer TItem>
		? Array<Draft<TItem>>
		: T extends object
			? { [TKey in keyof T]?: Draft<T[TKey]> }
			: T;

/** The value of a block while it is edited, when any field can still be missing. */
export type BlockDraft<TBlock extends Block = Block> = Draft<InferFields<TBlock["fields"]>>;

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

export interface BlockForm<TBlock extends Block = Block> {
	readonly block: TBlock;
	readonly value: BlockDraft<TBlock>;
	/** By path in the block, e.g. `items.0.label`. Only show them once `showIssues` is set. */
	readonly issues: IssuesByPath;
	readonly showIssues: boolean;
	/** Changes any number of fields at once. In rich text, they are also undone together. */
	update: (getValue: (value: BlockDraft<TBlock>) => BlockDraft<TBlock>) => void;
	/** Changes one field. Removes it, if `value` is `undefined`. */
	setValue: (path: Path, value: unknown) => void;
	/** `undefined` if there is no such file, e.g. because none was chosen yet. */
	getMedia: (id: string | undefined) => BlockMedia | undefined;
}

export function createBlockForm<TBlock extends Block>(params: {
	block: TBlock;
	value: unknown;
	/** The current value, if it can change before `value` does, e.g. with two updates in a row. */
	getLatestValue?: () => unknown;
	onChange: (value: BlockDraft<TBlock>) => void;
	issues: IssuesByPath;
	showIssues: boolean;
	media: ReadonlyArray<Option>;
}): BlockForm<TBlock> {
	const {
		block,
		value,
		getLatestValue = () => value,
		onChange,
		issues,
		showIssues,
		media,
	} = params;

	const update: BlockForm<TBlock>["update"] = (getValue) => {
		onChange(getValue(getLatestValue() as BlockDraft<TBlock>));
	};

	return {
		block,
		value: value as BlockDraft<TBlock>,
		issues,
		showIssues,
		update,

		setValue(path, fieldValue) {
			update((current) => setIn(current, path, fieldValue) as BlockDraft<TBlock>);
		},

		getMedia(id) {
			const option = id != null && id !== "" ? media.find((item) => item.id === id) : undefined;

			if (option?.url == null) {
				return undefined;
			}

			const { label, url, contentType, width, height } = option;

			return { id: option.id, label, url, contentType, width, height };
		},
	};
}

function isFieldOfKind<TField extends Field>(
	field: Field | undefined,
	kind: TField["kind"],
): field is TField {
	return field?.kind === kind;
}

/** The field at `path` in the value of a block, including the items of arrays, or `undefined` if there is none. */
export function getBlockField(block: Block, value: unknown, path: Path): Field | undefined {
	let fields: Fields | undefined = block.fields;
	let field: Field | undefined;

	for (const [index, key] of path.entries()) {
		if (fields != null) {
			field = Object.hasOwn(fields, key) ? fields[key] : undefined;
		} else if (isFieldOfKind<ArrayField>(field, "array") && typeof key === "number") {
			field = field.item;
		} else if (isFieldOfKind<BlocksField>(field, "blocks") && typeof key === "number") {
			/** Sections are stored as `{ id, type, data }`, so the next key is `data`. */
			const type = getIn(value, [...path.slice(0, index + 1), "type"]);
			const section: Block | undefined =
				typeof type === "string" && Object.hasOwn(field.blocks, type)
					? (field.blocks[type] as Block)
					: undefined;

			return section != null && path[index + 1] === "data" && path.length > index + 2
				? getBlockField(section, getIn(value, path.slice(0, index + 2)), path.slice(index + 2))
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
