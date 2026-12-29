import { mediaCollectionName } from "../shared/media-collection.ts";
import type { Editor } from "@tiptap/core";

import {
	type RichTextField,
	type RichTextMarkType,
	createEntryLink,
	getCustomNodes,
	isSafeHref,
	parseEntryLink,
} from "../schema/rich-text.ts";
import { isCompactField } from "./items.ts";
import type { Option } from "./options.ts";
import type { BlockStorage } from "./rich-text.ts";

/** What the toolbar of a rich text field does, without any ui, for tiptap's editor in any framework. */

const nodeActions = [
	"bulletList",
	"orderedList",
	"blockquote",
	"codeBlock",
	"horizontalRule",
] as const;

type MarkAction = Exclude<RichTextMarkType, "link">;
type NodeAction = (typeof nodeActions)[number];

export type RichTextAction = MarkAction | NodeAction | "redo" | "undo";

/** `paragraph`, or e.g. `heading-2`. */
export type TextStyle = "paragraph" | `heading-${number}`;

/** What the field allows, in the order to show it in. */
export interface RichTextToolbar {
	/** Empty without headings. */
	textStyles: ReadonlyArray<TextStyle>;
	marks: ReadonlyArray<MarkAction>;
	nodes: ReadonlyArray<NodeAction>;
	hasLinks: boolean;
	hasTables: boolean;
	/** Compact fields have no buttons to undo, and redo, like text inputs. The keyboard shortcuts work in all fields. */
	hasHistory: boolean;
}

export function getRichTextToolbar(field: RichTextField): RichTextToolbar {
	const nodes = new Set<string>(field.nodes);

	return {
		textStyles: nodes.has("heading")
			? ["paragraph", ...field.headingLevels.map((level) => `heading-${level}` as const)]
			: [],
		marks: field.marks.filter((mark) => mark !== "link"),
		nodes: nodeActions.filter((name) => nodes.has(name)),
		hasLinks: field.marks.includes("link"),
		hasTables: nodes.has("table"),
		hasHistory: !isCompactField(field),
	};
}

/** What the toolbar shows at the selection. Read it again after every transaction of the editor. */
export interface RichTextToolbarState {
	textStyle: TextStyle;
	active: Readonly<Partial<Record<RichTextAction, boolean>>>;
	disabled: Readonly<Partial<Record<RichTextAction, boolean>>>;
	isLink: boolean;
	/** Cells only have text, so text styles, and all nodes but inline blocks, are turned off in them. */
	isInTable: boolean;
	/** The custom blocks which can be inserted. */
	blocks: ReadonlyArray<{ name: string; label: string }>;
}

export function getRichTextToolbarState(
	editor: Editor,
	field: RichTextField,
): RichTextToolbarState {
	const toolbar = getRichTextToolbar(field);
	const level = field.headingLevels.find((level) => editor.isActive("heading", { level }));
	const isInTable = editor.isActive("table");
	const actions = [...toolbar.marks, ...toolbar.nodes];

	return {
		textStyle: level != null ? `heading-${level}` : "paragraph",
		active: Object.fromEntries(actions.map((name) => [name, editor.isActive(name)])),
		disabled: {
			...Object.fromEntries(toolbar.nodes.map((name) => [name, isInTable])),
			undo: !editor.can().undo(),
			redo: !editor.can().redo(),
		},
		isLink: editor.isActive("link"),
		isInTable,
		blocks: Object.entries(isInTable ? field.inlineBlocks : getCustomNodes(field)).map(
			([name, { label }]) => ({ name, label }),
		),
	};
}

/** Turns a mark, or node, on or off at the selection. */
export function runRichTextAction(editor: Editor, action: RichTextAction): void {
	const chain = editor.chain().focus();

	switch (action) {
		case "undo": {
			chain.undo().run();
			break;
		}

		case "redo": {
			chain.redo().run();
			break;
		}

		case "bulletList": {
			chain.toggleBulletList().run();
			break;
		}

		case "orderedList": {
			chain.toggleOrderedList().run();
			break;
		}

		case "blockquote": {
			chain.toggleBlockquote().run();
			break;
		}

		case "codeBlock": {
			chain.toggleCodeBlock().run();
			break;
		}

		case "horizontalRule": {
			chain.setHorizontalRule().run();
			break;
		}

		default: {
			chain.toggleMark(action).run();
		}
	}
}

export function setTextStyle(editor: Editor, style: TextStyle): void {
	const chain = editor.chain().focus();

	if (style === "paragraph") {
		chain.setParagraph().run();
	} else {
		const level = Number(style.replace("heading-", "")) as 1 | 2 | 3 | 4 | 5 | 6;

		chain.setHeading({ level }).run();
	}
}

/** Inserts an empty custom block, whose view should show its form right away, see `BlockStorage`. */
export function insertBlock(editor: Editor, field: RichTextField, name: string): void {
	const block = getCustomNodes(field)[name]!;

	(editor.storage as unknown as Record<string, BlockStorage>)[name]!.openNext = true;

	editor.chain().focus().insertContent({ type: name, attrs: block.defaultValue() }).run();
}

const tableCommands = {
	insert: (editor) => editor.commands.insertTable(),
	"row-above": (editor) => editor.commands.addRowBefore(),
	"row-below": (editor) => editor.commands.addRowAfter(),
	"column-before": (editor) => editor.commands.addColumnBefore(),
	"column-after": (editor) => editor.commands.addColumnAfter(),
	"header-row": (editor) => editor.commands.toggleHeaderRow(),
	"header-column": (editor) => editor.commands.toggleHeaderColumn(),
	/** Deleting the only row, or column, deletes the table. */
	"delete-row": (editor) => editor.commands.deleteRow() || editor.commands.deleteTable(),
	"delete-column": (editor) => editor.commands.deleteColumn() || editor.commands.deleteTable(),
	delete: (editor) => editor.commands.deleteTable(),
} satisfies Record<string, (editor: Editor) => boolean>;

export type TableAction = keyof typeof tableCommands;

/** What can be done with the table at the selection, or only `insert` without one. */
export function getTableActions(isInTable: boolean): ReadonlyArray<TableAction> {
	return (Object.keys(tableCommands) as Array<TableAction>).filter(
		(action) => (action === "insert") !== isInTable,
	);
}

export function runTableAction(editor: Editor, action: TableAction): void {
	editor.commands.focus();
	tableCommands[action](editor);
}

/** What the form for a link edits: a url, or an entry, optionally with the id of a heading in it. */
export interface LinkDraft {
	/** The name of a collection, or `undefined` for a url. */
	collection: string | undefined;
	href: string;
	entryId: string | undefined;
	hash: string;
}

export type LinkError =
	| { field: "entry"; code: "entry-required" }
	| { field: "hash"; code: "invalid-hash" }
	| { field: "href"; code: "invalid-url" };

/** The link at the selection, or an empty one. */
export function getLinkDraft(editor: Editor): LinkDraft {
	const { href = "" } = editor.getAttributes("link") as { href?: string };
	const entry = parseEntryLink(href);

	return {
		collection: entry?.collection,
		href: entry != null ? "" : href,
		entryId: entry?.id,
		hash: entry?.hash ?? "",
	};
}

function resolveLink(
	draft: LinkDraft,
	options: ReadonlyArray<Option>,
): { error: LinkError } | { href: string; text: string } {
	if (draft.collection == null) {
		const href = draft.href.trim();

		return isSafeHref(href)
			? { href, text: href }
			: { error: { field: "href", code: "invalid-url" } };
	}

	const entry = options.find((option) => option.id === draft.entryId);

	if (entry == null) {
		return { error: { field: "entry", code: "entry-required" } };
	}

	const hash = draft.hash.trim().replace(/^#/, "");

	if (/[\s#]/.test(hash)) {
		return { error: { field: "hash", code: "invalid-hash" } };
	}

	return {
		href: createEntryLink({
			collection: draft.collection,
			id: entry.id,
			hash: hash !== "" ? hash : undefined,
		}),
		text: entry.label,
	};
}

/**
 * Adds the link to the selection, or changes the one which is there. Without a selection, inserts the url, or the title of
 * the entry. Returns what is wrong with the draft, if anything, and changes nothing then. The `options` are the entries of
 * the collection.
 */
export function applyLink(
	editor: Editor,
	draft: LinkDraft,
	options: ReadonlyArray<Option>,
): LinkError | undefined {
	const link = resolveLink(draft, options);

	if ("error" in link) {
		return link.error;
	}

	const { href, text } = link;
	const chain = editor.chain().focus().extendMarkRange("link");

	if (editor.state.selection.empty && !editor.isActive("link")) {
		chain.insertContent({ type: "text", text, marks: [{ type: "link", attrs: { href } }] }).run();
	} else {
		chain.setLink({ href }).run();
	}

	return undefined;
}

export function removeLink(editor: Editor): void {
	editor.chain().focus().extendMarkRange("link").unsetLink().run();
}

/** Whether links can lead to a heading of an entry. Files have none. */
export function hasHeadings(collection: string): boolean {
	return collection !== mediaCollectionName;
}
