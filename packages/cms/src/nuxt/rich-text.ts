import {
	type RichTextDocument,
	type RichTextMarkGroup,
	type RichTextNode,
	type RichTextTableCell,
	type RichTextTextNode,
	getCodeBlock,
	getLinkHref,
	getListItemContent,
	getTableRows,
	groupMarks,
	isTextNode,
} from "../schema/public.ts";
import { type Component, type FunctionalComponent, type VNodeChild, h } from "vue";

/** Rendered instead of the html elements of a node, or mark. The content is passed as the default slot. */
export interface RichTextComponents {
	/** Receives `level`, and `id`, which is added with `addHeadingIds()`. */
	heading?: Component;
	/** Receives `code`, and `language`, which can be undefined. E.g. for syntax highlighting. */
	codeBlock?: Component;
	/** Receives `href`, e.g. `NuxtLink`. */
	link?: Component;
}

interface RichTextProps {
	value: RichTextDocument | ReadonlyArray<RichTextNode>;
	/** Components for the custom blocks, and inline blocks, of the field, which receive the block's field values as props. */
	blocks?: Readonly<Record<string, Component>>;
	/** Components for headings, code blocks, and links. */
	components?: RichTextComponents;
}

/** The same for all nested nodes. */
type Options = Required<Pick<RichTextProps, "blocks" | "components">>;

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

function renderText(
	node: RichTextMarkGroup | RichTextTextNode,
	components: RichTextComponents,
): VNodeChild {
	if (!("mark" in node)) {
		return node.text;
	}

	const { mark, content } = node;
	const element = elements[mark.type];
	const children = content.map((child) => renderText(child, components));

	if (element == null) {
		return children;
	}

	if (element === "a") {
		const href = getLinkHref(mark);

		return components.link != null
			? h(components.link, { href }, () => children)
			: h("a", { href }, children);
	}

	return h(element, children);
}

function renderRow(
	cells: ReadonlyArray<RichTextTableCell>,
	scope: "col" | "row",
	options: Options,
): VNodeChild {
	return h(
		"tr",
		cells.map((cell) =>
			h(
				cell.isHeader ? "th" : "td",
				cell.isHeader ? { scope } : {},
				renderNodes(cell.content, options),
			),
		),
	);
}

function renderNode(node: RichTextMarkGroup | RichTextNode, options: Options): VNodeChild {
	const { blocks, components } = options;

	if ("mark" in node || isTextNode(node)) {
		return renderText(node, components);
	}

	const content = node.content ?? [];
	const children = renderNodes(content, options);

	switch (node.type) {
		case "paragraph": {
			/** Empty paragraphs are left over from editing, not spacing. */
			return content.length > 0 ? h("p", children) : null;
		}

		case "heading": {
			const { level = 2, id } = node.attrs ?? {};

			return components.heading != null
				? h(components.heading, { level, id }, () => children)
				: h(`h${String(level)}`, { id }, children);
		}

		case "bulletList": {
			return h("ul", children);
		}

		case "orderedList": {
			return h("ol", { start: node.attrs?.start }, children);
		}

		case "listItem": {
			return h("li", renderNodes(getListItemContent(node), options));
		}

		case "blockquote": {
			return h("blockquote", children);
		}

		case "codeBlock": {
			const { code, language } = getCodeBlock(node);

			return components.codeBlock != null
				? h(components.codeBlock, { code, language })
				: h("pre", [h("code", language != null ? { class: `language-${language}` } : {}, code)]);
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
							head.map((cells) => renderRow(cells, "col", options)),
						)
					: null,
				body.length > 0
					? h(
							"tbody",
							body.map((cells) => renderRow(cells, "row", options)),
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

function renderNodes(nodes: ReadonlyArray<RichTextNode>, options: Options): Array<VNodeChild> {
	return groupMarks(nodes).map((node) => renderNode(node, options));
}

/** Renders rich text without any custom blocks. For content which can have these, use `ContentText`. */
const RichText: FunctionalComponent<RichTextProps> = (props) => {
	const { value, blocks = {}, components = {} } = props;

	return renderNodes("type" in value ? value.content : value, { blocks, components });
};

RichText.props = ["value", "blocks", "components"];

export default RichText;
