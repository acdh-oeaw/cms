import * as v from "valibot";

import { createMessage } from "./messages.ts";
import { type Block, EntryIdSchema, type Field, type FieldParams, refine } from "./fields.ts";
import { isEqual } from "./is-equal.ts";
import { isSafeHref } from "./safe-href.ts";

export { isSafeHref };

/**
 * Rich text is stored as prosemirror json. Node and mark names follow tiptap's extensions, which the admin editor is
 * built with, so the stored json can be loaded into the editor as is.
 */
export const richTextMarks = [
	"bold",
	"italic",
	"underline",
	"strike",
	"code",
	"subscript",
	"superscript",
	"link",
] as const;

export type RichTextMarkType = (typeof richTextMarks)[number];

/**
 * `doc`, `paragraph`, `text`, and `hardBreak` are always allowed. `listItem` is allowed with either list type, and
 * `tableRow`, `tableHeader`, and `tableCell` with `table`.
 */
export const richTextNodes = [
	"heading",
	"bulletList",
	"orderedList",
	"blockquote",
	"codeBlock",
	"horizontalRule",
	"table",
] as const;

export type RichTextNodeType = (typeof richTextNodes)[number];

const builtInNodeTypes = new Set<string>([
	"doc",
	"paragraph",
	"text",
	"hardBreak",
	"listItem",
	"tableRow",
	"tableHeader",
	"tableCell",
	...richTextNodes,
]);

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface RichTextMark {
	type: string;
	attrs?: Record<string, unknown>;
}

export interface RichTextTextNode {
	type: "text";
	text: string;
	marks?: Array<RichTextMark>;
}

export interface RichTextElementNode {
	type: string;
	attrs?: Record<string, unknown>;
	content?: Array<RichTextNode>;
}

export type RichTextNode = RichTextElementNode | RichTextTextNode;

export interface RichTextDocument {
	type: "doc";
	content: Array<RichTextElementNode>;
}

export function isTextNode(node: RichTextNode): node is RichTextTextNode {
	return node.type === "text";
}

/** Without empty paragraphs, which are not rendered, e.g. the one tiptap keeps after a trailing block. */
export function getVisibleNodes(document: RichTextDocument): Array<RichTextNode> {
	return document.content.filter(
		(node) => isTextNode(node) || node.type !== "paragraph" || (node.content?.length ?? 0) > 0,
	);
}

/** Whether there is any text, or custom block - and not only e.g. empty paragraphs. */
export function hasRichTextContent(document: RichTextDocument): boolean {
	const hasContent = (node: RichTextNode): boolean => {
		if (isTextNode(node)) {
			return node.text.trim() !== "";
		}

		return !builtInNodeTypes.has(node.type) || (node.content?.some(hasContent) ?? false);
	};

	return document.content.some(hasContent);
}

export interface RichTextTableCell {
	isHeader: boolean;
	/** Without the paragraph around it, if there is only one. */
	content: Array<RichTextNode>;
}

/** For renderers: the rows of a table, by the section they belong to. */
export function getTableRows(table: RichTextElementNode): {
	/** The rows at the top with only header cells. */
	head: Array<Array<RichTextTableCell>>;
	body: Array<Array<RichTextTableCell>>;
} {
	const rows = ((table.content ?? []) as Array<RichTextElementNode>).map((row) => {
		return ((row.content ?? []) as Array<RichTextElementNode>).map((cell): RichTextTableCell => {
			const paragraphs = (cell.content ?? []) as Array<RichTextElementNode>;

			return {
				isHeader: cell.type === "tableHeader",
				content: paragraphs.length === 1 ? (paragraphs[0]!.content ?? []) : paragraphs,
			};
		});
	});
	const firstBodyRow = rows.findIndex((cells) => cells.some((cell) => !cell.isHeader));
	const headLength = firstBodyRow === -1 ? rows.length : firstBodyRow;

	return { head: rows.slice(0, headLength), body: rows.slice(headLength) };
}

/**
 * For renderers: the content of a list item. Without the paragraph around its text, unless it has several paragraphs, so
 * that lists have no space between their items.
 */
export function getListItemContent(listItem: RichTextElementNode): Array<RichTextNode> {
	const [first, ...rest] = listItem.content ?? [];

	if (
		first == null ||
		isTextNode(first) ||
		first.type !== "paragraph" ||
		rest.some((node) => node.type === "paragraph")
	) {
		return listItem.content ?? [];
	}

	return [...(first.content ?? []), ...rest];
}

/** For renderers: the text of a code block, and its language, if it has one. */
export function getCodeBlock(codeBlock: RichTextElementNode): {
	code: string;
	language: string | undefined;
} {
	const { language } = codeBlock.attrs ?? {};

	return {
		code: (codeBlock.content ?? []).map((node) => (isTextNode(node) ? node.text : "")).join(""),
		language: typeof language === "string" && language !== "" ? language : undefined,
	};
}

/** Text which has the same mark. Text can have other marks inside of it. */
export interface RichTextMarkGroup {
	mark: RichTextMark;
	content: Array<RichTextMarkGroup | RichTextTextNode>;
}

/**
 * For renderers: groups adjacent text by its marks, outermost first, so that each mark is a single element, e.g. a link
 * of which only one word is bold. Links are always the outermost element, so that they are never split.
 *
 * The marks of a text are the groups around it, so its own `marks` can be ignored.
 */
export function groupMarks(
	nodes: ReadonlyArray<RichTextNode>,
): Array<RichTextMarkGroup | RichTextNode> {
	const groups: Array<RichTextMarkGroup | RichTextNode> = [];
	let parents: Array<RichTextMarkGroup> = [];

	for (const node of nodes) {
		if (!isTextNode(node)) {
			groups.push(node);
			parents = [];
			continue;
		}

		const marks = (node.marks ?? []).toSorted(
			(a, b) => Number(b.type === "link") - Number(a.type === "link"),
		);
		const firstDifference = marks.findIndex(
			(mark, index) => parents[index] == null || !isEqual(parents[index].mark, mark),
		);

		parents = parents.slice(0, firstDifference === -1 ? marks.length : firstDifference);

		for (const mark of marks.slice(parents.length)) {
			const group: RichTextMarkGroup = { mark, content: [] };

			(parents.at(-1)?.content ?? groups).push(group);
			parents.push(group);
		}

		(parents.at(-1)?.content ?? groups).push(node);
	}

	return groups;
}

const entryLinkPattern = /^entry:([^/]+)\/([^/#]+)(?:#([^\s#]+))?$/;

export interface EntryLink {
	collection: string;
	id: string;
	/** The id of an element on the page of the entry, e.g. of a heading. */
	hash?: string;
}

/**
 * Links to entries are stored like urls, as `entry:<collection>/<id>`, optionally with a `#<hash>`, and resolved by
 * `resolveLinks()` of the reader.
 */
export function createEntryLink({ collection, id, hash }: EntryLink): string {
	return `entry:${collection}/${id}${hash != null ? `#${hash}` : ""}`;
}

export function parseEntryLink(href: unknown): EntryLink | undefined {
	const match = typeof href === "string" ? entryLinkPattern.exec(href) : null;

	return match != null
		? {
				collection: match[1]!,
				id: match[2]!,
				...(match[3] != null ? { hash: match[3] } : {}),
			}
		: undefined;
}

/** For renderers: a link to an entry has no url yet, so it would lead nowhere. */
export function getLinkHref(mark: RichTextMark): string {
	const href = mark.attrs?.href as string;

	if (parseEntryLink(href) != null) {
		throw new Error(
			`The link to "${href}" is not resolved. Pass the content through \`resolveLinks()\` of the reader before rendering it.`,
		);
	}

	return href;
}

/** Whether the field allows the link, i.e. a safe url, or an entry of one of its `linkCollections`. */
export function isAllowedLink(linkCollections: ReadonlyArray<string>, href: string): boolean {
	const link = parseEntryLink(href);

	return link != null
		? linkCollections.includes(link.collection) && v.is(EntryIdSchema, link.id)
		: isSafeHref(href);
}

/** Without translated fields, since the text around them is not the same in all languages either. */
export type RichTextBlocks = Readonly<Record<string, Block>>;

export interface RichTextField<
	TBlocks extends RichTextBlocks = RichTextBlocks,
	TInlineBlocks extends RichTextBlocks = RichTextBlocks,
> extends Field<"richText", v.GenericSchema<RichTextDocument>> {
	readonly marks: ReadonlyArray<RichTextMarkType>;
	readonly nodes: ReadonlyArray<RichTextNodeType>;
	readonly headingLevels: ReadonlyArray<HeadingLevel>;
	readonly blocks: TBlocks;
	readonly inlineBlocks: TInlineBlocks;
	readonly linkCollections: ReadonlyArray<string>;
}

/** All custom nodes, by name: names are unique across blocks and inline blocks. */
export function getCustomNodes(field: RichTextField): RichTextBlocks {
	return { ...field.blocks, ...field.inlineBlocks };
}

/** Defaults to no blocks, rather than any block - so that the renderer's block components can be checked. */
export function richText<
	// oxlint-disable-next-line typescript/no-generated-empty-object-type
	const TBlocks extends RichTextBlocks = Record<never, Block>,
	// oxlint-disable-next-line typescript/no-generated-empty-object-type
	const TInlineBlocks extends RichTextBlocks = Record<never, Block>,
>(
	params: FieldParams<RichTextDocument> & {
		marks?: ReadonlyArray<RichTextMarkType>;
		nodes?: ReadonlyArray<RichTextNodeType>;
		/** Defaults to levels 2 to 4, because the page title is the only level 1 heading. */
		headingLevels?: ReadonlyArray<HeadingLevel>;
		/** Custom block nodes, stored with their field values as the node's `attrs`. */
		blocks?: TBlocks;
		/** Custom nodes within a line of text, e.g. a button or footnote. Defined, and stored, like `blocks`. */
		inlineBlocks?: TInlineBlocks;
		/**
		 * Collections whose entries links can lead to, besides urls - including `media`, for files. Needs the mark `link`, and
		 * `resolveLinks()` of the reader to render them.
		 */
		linkCollections?: ReadonlyArray<string>;
	},
): RichTextField<TBlocks, TInlineBlocks> {
	const {
		label,
		description,
		validation,
		marks = [],
		nodes = [],
		headingLevels = [2, 3, 4],
		blocks = {} as TBlocks,
		inlineBlocks = {} as TInlineBlocks,
		linkCollections = [],
	} = params;

	for (const type of [...Object.keys(blocks), ...Object.keys(inlineBlocks)]) {
		if (builtInNodeTypes.has(type)) {
			throw new Error(`Rich text block "${type}" must not use the name of a built-in node.`);
		}

		if (Object.hasOwn(blocks, type) && Object.hasOwn(inlineBlocks, type)) {
			throw new Error(`Rich text block "${type}" must not be both a block and an inline block.`);
		}
	}

	if (linkCollections.length > 0 && !marks.includes("link")) {
		throw new Error('Rich text with `linkCollections` needs the mark "link".');
	}

	return {
		kind: "richText",
		label,
		description,
		marks,
		nodes,
		headingLevels,
		blocks,
		inlineBlocks,
		linkCollections,
		schema: refine(
			createRichTextSchema({ marks, nodes, headingLevels, blocks, inlineBlocks, linkCollections }),
			validation,
		),
		defaultValue: () => {
			return { type: "doc", content: [{ type: "paragraph" }] };
		},
	};
}

/**
 * Validates the document structure - which nodes may contain which - as well as node and mark attributes. Unknown
 * attributes, e.g. ones the editor adds for its own use, are stripped.
 */
function createRichTextSchema(params: {
	marks: ReadonlyArray<RichTextMarkType>;
	nodes: ReadonlyArray<RichTextNodeType>;
	headingLevels: ReadonlyArray<HeadingLevel>;
	blocks: RichTextBlocks;
	inlineBlocks: RichTextBlocks;
	linkCollections: ReadonlyArray<string>;
}): v.GenericSchema<RichTextDocument> {
	const { marks, nodes, headingLevels, blocks, inlineBlocks, linkCollections } = params;

	const allowedNodes = new Set(nodes);

	// oxlint-disable-next-line typescript/no-explicit-any
	type AnyVariantOption = any;

	const HrefSchema = v.pipe(
		v.string(),
		v.trim(),
		v.check(
			(href) => isAllowedLink(linkCollections, href),
			createMessage({ code: "link" }, "Must be an http(s), mailto, tel, or relative url."),
		),
	);

	const markOptions: Array<AnyVariantOption> = marks.map((type) => {
		if (type === "link") {
			return v.object({ type: v.literal("link"), attrs: v.object({ href: HrefSchema }) });
		}

		return v.object({ type: v.literal(type) });
	});

	const NonEmptyTextSchema = v.pipe(v.string(), v.nonEmpty());

	const TextSchema = v.object({
		type: v.literal("text"),
		text: NonEmptyTextSchema,
		marks:
			markOptions.length > 0
				? v.optional(v.array(v.variant("type", markOptions)))
				: v.optional(v.tuple([])),
	});

	const customNodeOptions = (blocks: RichTextBlocks): Array<AnyVariantOption> => {
		return Object.entries(blocks).map(([type, block]) => {
			return v.object({ type: v.literal(type), attrs: block.schema });
		});
	};

	const InlineSchema = v.variant("type", [
		TextSchema,
		v.object({ type: v.literal("hardBreak") }),
		...customNodeOptions(inlineBlocks),
	]);

	const ParagraphSchema = v.object({
		type: v.literal("paragraph"),
		content: v.optional(v.array(InlineSchema)),
	});

	const blockOptions: Array<AnyVariantOption> = [ParagraphSchema];

	// oxlint-disable-next-line prefer-const
	let BlockVariantSchema: v.GenericSchema<RichTextElementNode>;
	const BlockSchema = v.lazy(() => BlockVariantSchema);
	const BlockContentSchema = v.pipe(v.array(BlockSchema), v.minLength(1));

	const ListItemsSchema = v.pipe(
		v.array(v.object({ type: v.literal("listItem"), content: BlockContentSchema })),
		v.minLength(1),
	);

	if (allowedNodes.has("heading")) {
		blockOptions.push(
			v.object({
				type: v.literal("heading"),
				attrs: v.object({ level: v.picklist(headingLevels) }),
				content: v.optional(v.array(InlineSchema)),
			}),
		);
	}

	if (allowedNodes.has("bulletList")) {
		blockOptions.push(v.object({ type: v.literal("bulletList"), content: ListItemsSchema }));
	}

	if (allowedNodes.has("orderedList")) {
		blockOptions.push(
			v.object({
				type: v.literal("orderedList"),
				attrs: v.optional(v.object({ start: v.optional(v.pipe(v.number(), v.integer())) })),
				content: ListItemsSchema,
			}),
		);
	}

	if (allowedNodes.has("blockquote")) {
		blockOptions.push(v.object({ type: v.literal("blockquote"), content: BlockContentSchema }));
	}

	if (allowedNodes.has("codeBlock")) {
		blockOptions.push(
			v.object({
				type: v.literal("codeBlock"),
				attrs: v.optional(v.object({ language: v.nullish(v.string()) })),
				content: v.optional(
					v.array(v.object({ type: v.literal("text"), text: NonEmptyTextSchema })),
				),
			}),
		);
	}

	if (allowedNodes.has("horizontalRule")) {
		blockOptions.push(v.object({ type: v.literal("horizontalRule") }));
	}

	if (allowedNodes.has("table")) {
		/** Cells only have text, and are not merged, so that tables stay readable on small screens, and for screen readers. */
		const CellSchema = v.object({
			type: v.picklist(["tableHeader", "tableCell"]),
			content: v.pipe(v.array(ParagraphSchema), v.minLength(1)),
		});
		const RowSchema = v.object({
			type: v.literal("tableRow"),
			content: v.pipe(v.array(CellSchema), v.minLength(1)),
		});

		blockOptions.push(
			v.object({
				type: v.literal("table"),
				content: v.pipe(v.array(RowSchema), v.minLength(1)),
			}),
		);
	}

	blockOptions.push(...customNodeOptions(blocks));

	BlockVariantSchema = v.variant("type", blockOptions) as v.GenericSchema<RichTextElementNode>;

	return v.object({
		type: v.literal("doc"),
		content: v.array(BlockSchema),
	});
}
