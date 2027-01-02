import { type ComponentType, Fragment, type ReactNode } from "react";

import {
	type HeadingLevel,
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
} from "../schema/rich-text.ts";

/** Rendered instead of the html elements of a node, or mark. */
export interface RichTextComponents {
	/** The `id` is added with `addHeadingIds()`. */
	heading?: ComponentType<{ level: HeadingLevel; id: string | undefined; children: ReactNode }>;
	/** E.g. for syntax highlighting. */
	codeBlock?: ComponentType<{ code: string; language: string | undefined }>;
	link?: ComponentType<{ href: string; children: ReactNode }>;
}

export interface RichTextProps {
	value: ReadonlyArray<RichTextNode> | RichTextDocument;
	/** Components for the custom blocks, and inline blocks, of the field, which receive the block's field values as props. */
	// oxlint-disable-next-line typescript/no-explicit-any
	blocks?: Readonly<Record<string, ComponentType<any>>>;
	/** Components for headings, code blocks, and links. */
	components?: RichTextComponents;
}

/** The same for all nested nodes. */
type Options = Required<Pick<RichTextProps, "blocks" | "components">>;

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

function renderText(
	node: RichTextMarkGroup | RichTextTextNode,
	components: RichTextComponents,
): ReactNode {
	if (!("mark" in node)) {
		return node.text;
	}

	const { mark, content } = node;
	const Element = marks[mark.type];
	const children = content.map((child, index) => (
		// oxlint-disable-next-line react/no-array-index-key
		<Fragment key={index}>{renderText(child, components)}</Fragment>
	));

	if (Element == null) {
		return children;
	}

	if (Element === "a") {
		const Link = components.link ?? "a";

		return <Link href={getLinkHref(mark)}>{children}</Link>;
	}

	return <Element>{children}</Element>;
}

function renderRow(
	cells: ReadonlyArray<RichTextTableCell>,
	scope: "col" | "row",
	options: Options,
): ReactNode {
	return (
		<tr>
			{cells.map((cell, index) => {
				const children = <RichText value={cell.content} {...options} />;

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

function renderNode(node: RichTextMarkGroup | RichTextNode, options: Options): ReactNode {
	const { blocks, components } = options;

	if ("mark" in node || isTextNode(node)) {
		return renderText(node, components);
	}

	const content = node.content ?? [];
	const children = <RichText value={content} {...options} />;

	switch (node.type) {
		case "paragraph": {
			/** Empty paragraphs are editor artefacts - e.g. the one tiptap keeps after a trailing block - not spacing. */
			return content.length > 0 ? <p>{children}</p> : null;
		}

		case "heading": {
			const { level = 2, id } = (node.attrs ?? {}) as { level?: HeadingLevel; id?: string };

			if (components.heading != null) {
				return (
					<components.heading level={level} id={id}>
						{children}
					</components.heading>
				);
			}

			const Heading = `h${level}` as const;

			return <Heading id={id}>{children}</Heading>;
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
					<RichText value={getListItemContent(node)} {...options} />
				</li>
			);
		}

		case "blockquote": {
			return <blockquote>{children}</blockquote>;
		}

		case "codeBlock": {
			const { code, language } = getCodeBlock(node);

			if (components.codeBlock != null) {
				return <components.codeBlock code={code} language={language} />;
			}

			return (
				<pre>
					<code className={language != null ? `language-${language}` : undefined}>{code}</code>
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
								<Fragment key={index}>{renderRow(cells, "col", options)}</Fragment>
							))}
						</thead>
					)}
					{body.length > 0 && (
						<tbody>
							{body.map((cells, index) => (
								// oxlint-disable-next-line react/no-array-index-key
								<Fragment key={index}>{renderRow(cells, "row", options)}</Fragment>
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
	const { value, blocks = {}, components = {} } = props;

	const nodes = "type" in value ? value.content : value;

	/** Nodes have no ids, but are never reordered in the browser. */
	// oxlint-disable-next-line react/no-array-index-key
	return groupMarks(nodes).map((node, index) => (
		<Fragment key={index}>{renderNode(node, { blocks, components })}</Fragment>
	));
}
