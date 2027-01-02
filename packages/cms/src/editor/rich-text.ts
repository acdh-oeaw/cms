import { type Editor, Extension, type Extensions, Node, type NodeViewRenderer } from "@tiptap/core";
import { Code as CodeExtension } from "@tiptap/extension-code";
import { Subscript as SubscriptExtension } from "@tiptap/extension-subscript";
import { Superscript as SuperscriptExtension } from "@tiptap/extension-superscript";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Selection, TextSelection } from "@tiptap/pm/state";
import { StarterKit } from "@tiptap/starter-kit";

import type { Block } from "../schema/fields.ts";
import { type RichTextField, isAllowedLink, parseEntryLink } from "../schema/rich-text.ts";
import { PastedTables } from "./pasted-tables.ts";

/**
 * Custom blocks are atom nodes - not editable as rich text - whose attributes hold the block's field values.
 */
function createBlockNode(name: string, block: Block, view: NodeViewRenderer, inline = false): Node {
	/** For what is missing in the document. Not for optional fields, which are missing because they were cleared. */
	const defaults = Object.fromEntries(
		Object.entries(block.defaultValue()).filter(([key]) => block.fields[key]?.optional !== true),
	);
	const tag = inline ? "span" : "div";

	return Node.create({
		name,
		group: inline ? "inline" : "block",
		inline,
		atom: true,
		draggable: !inline,
		selectable: true,

		addOptions() {
			return { block };
		},

		addStorage(): BlockStorage {
			return { openNext: false };
		},

		addAttributes() {
			return Object.fromEntries(
				Object.keys(block.fields).map((key) => [
					key,
					{
						default: defaults[key],
						/** All attributes are serialised together into `data-attrs`, see `renderHTML()`. */
						rendered: false,
						parseHTML(element: HTMLElement) {
							const attrs = JSON.parse(element.dataset.attrs ?? "{}") as Record<string, unknown>;
							return attrs[key] ?? defaults[key];
						},
					},
				]),
			);
		},

		/** Used for copy and paste, within and between editors. */
		parseHTML() {
			return [{ tag: `${tag}[data-cms-block="${name}"]` }];
		},

		renderHTML({ node }) {
			return [tag, { "data-cms-block": name, "data-attrs": JSON.stringify(node.attrs) }];
		},

		addNodeView() {
			return view;
		},
	});
}

export interface BlockStorage {
	/** Set before inserting a block, to show its form right away. */
	openNext: boolean;
}

/**
 * Moves to the start or end of the text. Browsers would leave a rich text field in a block for the text around it.
 */
function moveToBoundary(editor: Editor, boundary: "end" | "start", isExtending: boolean): boolean {
	return editor.commands.command(({ state, tr, dispatch }) => {
		const target = boundary === "start" ? Selection.atStart(tr.doc) : Selection.atEnd(tr.doc);
		const selection = isExtending
			? TextSelection.between(state.selection.$anchor, target.$head)
			: target;

		dispatch?.(tr.setSelection(selection).scrollIntoView());

		return true;
	});
}

const BoundaryKeys = Extension.create({
	name: "boundaryKeys",

	addKeyboardShortcuts() {
		const keys = { start: ["Ctrl-Home", "Meta-ArrowUp"], end: ["Ctrl-End", "Meta-ArrowDown"] };

		return Object.fromEntries(
			(["start", "end"] as const).flatMap((boundary) =>
				keys[boundary].flatMap((key) => [
					[key, () => moveToBoundary(this.editor, boundary, false)],
					[`Shift-${key}`, () => moveToBoundary(this.editor, boundary, true)],
				]),
			),
		);
	},
});

/** Merged cells are not supported, so e.g. pasted ones become a single cell, and tiptap adds the missing ones. */
const cellConfig = {
	content: "paragraph+",

	addAttributes() {
		return {
			colspan: { default: 1, rendered: false, parseHTML: () => 1 },
			rowspan: { default: 1, rendered: false, parseHTML: () => 1 },
			colwidth: { default: null, rendered: false, parseHTML: () => null },
		};
	},
};

/**
 * The extensions for tiptap's editor, which only allow what the field allows. The `views` render the custom blocks, and
 * edit their attributes, with `updateAttributes()`. The block is in the `options` of their `extension`. Create them with
 * tiptap's adapter for the framework, e.g. with `ReactNodeViewRenderer()`, or `VueNodeViewRenderer()`.
 */
export function createRichTextExtensions(
	field: RichTextField,
	views: {
		block: NodeViewRenderer;
		inlineBlock: NodeViewRenderer;
	},
): Extensions {
	const marks = new Set(field.marks);
	const nodes = new Set(field.nodes);
	const hasLists = nodes.has("bulletList") || nodes.has("orderedList");

	/** Disabled extensions also disable their input rules, keyboard shortcuts, and paste handling. */
	return [
		BoundaryKeys,
		StarterKit.configure({
			heading: nodes.has("heading") ? { levels: [...field.headingLevels] } : false,
			bulletList: nodes.has("bulletList") ? {} : false,
			orderedList: nodes.has("orderedList") ? {} : false,
			listItem: hasLists ? {} : false,
			listKeymap: hasLists ? {} : false,
			blockquote: nodes.has("blockquote") ? {} : false,
			codeBlock: nodes.has("codeBlock") ? {} : false,
			horizontalRule: nodes.has("horizontalRule") ? {} : false,
			bold: marks.has("bold") ? {} : false,
			italic: marks.has("italic") ? {} : false,
			underline: marks.has("underline") ? {} : false,
			strike: marks.has("strike") ? {} : false,
			/** See below. */
			code: false,
			link: marks.has("link")
				? {
						openOnClick: false,
						autolink: true,
						defaultProtocol: "https",
						isAllowedUri(url, { defaultValidate }) {
							/** Tiptap does not know the protocol of links to entries. */
							return (
								(parseEntryLink(url) != null || defaultValidate(url)) &&
								isAllowedLink(field.linkCollections, url)
							);
						},
					}
				: false,
		}),
		...(nodes.has("table")
			? [
					PastedTables,
					Table,
					TableRow,
					TableHeader.extend(cellConfig),
					TableCell.extend(cellConfig),
				]
			: []),
		/** Tiptap does not allow other marks on code by default, e.g. links, and would remove them from existing content. */
		...(marks.has("code") ? [CodeExtension.extend({ excludes: "" })] : []),
		...(marks.has("subscript") ? [SubscriptExtension] : []),
		...(marks.has("superscript") ? [SuperscriptExtension] : []),
		...Object.entries(field.blocks).map(([name, block]) =>
			createBlockNode(name, block, views.block),
		),
		...Object.entries(field.inlineBlocks).map(([name, block]) => {
			return createBlockNode(name, block, views.inlineBlock, true);
		}),
	];
}
