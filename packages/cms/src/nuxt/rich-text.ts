import {
	type RichTextDocument,
	type RichTextMarkGroup,
	type RichTextNode,
	type RichTextTableCell,
	type RichTextTextNode,
	getLinkHref,
	getListItemContent,
	getTableRows,
	groupMarks,
	isTextNode,
} from "../schema/public.ts";
import { type Component, type FunctionalComponent, type VNodeChild, h } from "vue";

interface RichTextProps {
	value: RichTextDocument | ReadonlyArray<RichTextNode>;
	/** Components for the custom blocks, and inline blocks, of the field, which receive the block's field values as props. */
	blocks?: Readonly<Record<string, Component>>;
}

type Blocks = NonNullable<RichTextProps["blocks"]>;

const elements: Readonly<Record<string, string>> = {
	bold: "strong",
	code: "code",
	italic: "em",
	link: "a",
	strike: "s",
	subscript: "sub",
	superscript: "sup",
	underline: "u",
};

function renderText(node: RichTextMarkGroup | RichTextTextNode): VNodeChild {
	if (!("mark" in node)) {
		return node.text;
	}

	const { mark, content } = node;
	const element = elements[mark.type];
	const children = content.map((child) => renderText(child));

	if (element == null) {
		return children;
	}

	return h(element, element === "a" ? { href: getLinkHref(mark) } : {}, children);
}

function renderRow(
	cells: ReadonlyArray<RichTextTableCell>,
	scope: "col" | "row",
	blocks: Blocks,
): VNodeChild {
	return h(
		"tr",
		cells.map((cell) =>
			h(
				cell.isHeader ? "th" : "td",
				cell.isHeader ? { scope } : {},
				renderNodes(cell.content, blocks),
			),
		),
	);
}

function renderNode(node: RichTextMarkGroup | RichTextNode, blocks: Blocks): VNodeChild {
	if ("mark" in node || isTextNode(node)) {
		return renderText(node);
	}

	const content = node.content ?? [];
	const children = renderNodes(content, blocks);

	switch (node.type) {
		case "paragraph": {
			/** Empty paragraphs are left over from editing, not spacing. */
			return content.length > 0 ? h("p", children) : null;
		}

		case "heading": {
			return h(`h${String(node.attrs?.level ?? 2)}`, children);
		}

		case "bulletList": {
			return h("ul", children);
		}

		case "orderedList": {
			return h("ol", { start: node.attrs?.start }, children);
		}

		case "listItem": {
			return h("li", renderNodes(getListItemContent(node), blocks));
		}

		case "blockquote": {
			return h("blockquote", children);
		}

		case "codeBlock": {
			return h("pre", [h("code", children)]);
		}

		case "horizontalRule": {
			return h("hr");
		}

		case "hardBreak": {
			return h("br");
		}

		case "table": {
			const { head, body } = getTableRows(node);

			return h("table", [
				head.length > 0
					? h(
							"thead",
							head.map((cells) => renderRow(cells, "col", blocks)),
						)
					: null,
				body.length > 0
					? h(
							"tbody",
							body.map((cells) => renderRow(cells, "row", blocks)),
						)
					: null,
			]);
		}

		default: {
			const block = blocks[node.type];

			/** The schema only allows configured blocks, so a missing component is a bug, not a content error. */
			if (block == null) {
				throw new Error(`No component for rich text block "${node.type}".`);
			}

			return h(block, node.attrs);
		}
	}
}

function renderNodes(nodes: ReadonlyArray<RichTextNode>, blocks: Blocks): Array<VNodeChild> {
	return groupMarks(nodes).map((node) => renderNode(node, blocks));
}

/** Renders rich text without any custom blocks. For content which can have these, use `ContentText`. */
const RichText: FunctionalComponent<RichTextProps> = (props) => {
	const { value, blocks = {} } = props;

	return renderNodes("type" in value ? value.content : value, blocks);
};

RichText.props = ["value", "blocks"];

export default RichText;
