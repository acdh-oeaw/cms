import { type ComponentType, Fragment, type ReactNode } from "react";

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
} from "../schema/rich-text.ts";

export interface RichTextProps {
	value: ReadonlyArray<RichTextNode> | RichTextDocument;
	/** Components for the custom blocks, and inline blocks, of the field, which receive the block's field values as props. */
	// oxlint-disable-next-line typescript/no-explicit-any
	blocks?: Readonly<Record<string, ComponentType<any>>>;
}

const marks: Readonly<Record<string, "a" | "code" | "em" | "s" | "strong" | "sub" | "sup" | "u">> =
	{
		bold: "strong",
		code: "code",
		italic: "em",
		link: "a",
		strike: "s",
		subscript: "sub",
		superscript: "sup",
		underline: "u",
	};

function renderText(node: RichTextMarkGroup | RichTextTextNode): ReactNode {
	if (!("mark" in node)) {
		return node.text;
	}

	const { mark, content } = node;
	const Element = marks[mark.type];
	const children = content.map((child, index) => (
		// oxlint-disable-next-line react/no-array-index-key
		<Fragment key={index}>{renderText(child)}</Fragment>
	));

	if (Element == null) {
		return children;
	}

	return Element === "a" ? (
		<a href={getLinkHref(mark)}>{children}</a>
	) : (
		<Element>{children}</Element>
	);
}

function renderRow(
	cells: ReadonlyArray<RichTextTableCell>,
	scope: "col" | "row",
	blocks: NonNullable<RichTextProps["blocks"]>,
): ReactNode {
	return (
		<tr>
			{cells.map((cell, index) => {
				const children = <RichText value={cell.content} blocks={blocks} />;

				return cell.isHeader ? (
					// oxlint-disable-next-line react/no-array-index-key
					<th key={index} scope={scope}>
						{children}
					</th>
				) : (
					// oxlint-disable-next-line react/no-array-index-key
					<td key={index}>{children}</td>
				);
			})}
		</tr>
	);
}

function renderNode(
	node: RichTextMarkGroup | RichTextNode,
	blocks: NonNullable<RichTextProps["blocks"]>,
): ReactNode {
	if ("mark" in node || isTextNode(node)) {
		return renderText(node);
	}

	const content = node.content ?? [];
	const children = <RichText value={content} blocks={blocks} />;

	switch (node.type) {
		case "paragraph": {
			/** Empty paragraphs are editor artefacts - e.g. the one tiptap keeps after a trailing block - not spacing. */
			return content.length > 0 ? <p>{children}</p> : null;
		}

		case "heading": {
			const Heading = `h${String(node.attrs?.level ?? 2)}` as "h2";

			return <Heading>{children}</Heading>;
		}

		case "bulletList": {
			return <ul>{children}</ul>;
		}

		case "orderedList": {
			return <ol start={node.attrs?.start as number | undefined}>{children}</ol>;
		}

		case "listItem": {
			return (
				<li>
					<RichText value={getListItemContent(node)} blocks={blocks} />
				</li>
			);
		}

		case "blockquote": {
			return <blockquote>{children}</blockquote>;
		}

		case "codeBlock": {
			return (
				<pre>
					<code>{content.map((child) => (isTextNode(child) ? child.text : "")).join("")}</code>
				</pre>
			);
		}

		case "horizontalRule": {
			return <hr />;
		}

		case "table": {
			const { head, body } = getTableRows(node);

			return (
				<table>
					{head.length > 0 && (
						<thead>
							{head.map((cells, index) => (
								// oxlint-disable-next-line react/no-array-index-key
								<Fragment key={index}>{renderRow(cells, "col", blocks)}</Fragment>
							))}
						</thead>
					)}
					{body.length > 0 && (
						<tbody>
							{body.map((cells, index) => (
								// oxlint-disable-next-line react/no-array-index-key
								<Fragment key={index}>{renderRow(cells, "row", blocks)}</Fragment>
							))}
						</tbody>
					)}
				</table>
			);
		}

		case "hardBreak": {
			return <br />;
		}

		default: {
			const Block = blocks[node.type];

			/** The schema only allows configured blocks, so a missing component is a bug, not a content error. */
			if (Block == null) {
				throw new Error(`No component for rich text block "${node.type}".`);
			}

			return <Block {...node.attrs} />;
		}
	}
}

/** Renders the value of a rich text field. For react, e.g. in next.js - there is an astro component too. */
export function RichText(props: RichTextProps): ReactNode {
	const { value, blocks = {} } = props;

	const nodes = "type" in value ? value.content : value;

	/** Nodes have no ids, but are never reordered in the browser. */
	// oxlint-disable-next-line react/no-array-index-key
	return groupMarks(nodes).map((node, index) => (
		<Fragment key={index}>{renderNode(node, blocks)}</Fragment>
	));
}
