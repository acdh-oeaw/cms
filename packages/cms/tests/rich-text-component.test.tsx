import { expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { RichText } from "../src/components/rich-text.tsx";
import type { RichTextNode } from "../src/schema/rich-text.ts";

function render(content: ReadonlyArray<RichTextNode>) {
	return renderToStaticMarkup(
		<RichText
			value={content}
			blocks={{ note: (props: { text: string }) => <b>{props.text}</b> }}
		/>,
	);
}

test("renders nodes, nested marks, and blocks", () => {
	expect(
		render([
			{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "A" }] },
			{
				type: "paragraph",
				content: [
					{
						type: "text",
						text: "B",
						marks: [{ type: "link", attrs: { href: "/b" } }, { type: "bold" }],
					},
					{ type: "hardBreak" },
				],
			},
			{ type: "codeBlock", content: [{ type: "text", text: "<c>" }] },
			{ type: "note", attrs: { text: "D" } },
		]),
	).toBe(
		'<h3>A</h3><p><a href="/b"><strong>B</strong></a><br/></p><pre><code>&lt;c&gt;</code></pre><b>D</b>',
	);
});

test("renders inline blocks within text", () => {
	expect(
		render([
			{
				type: "paragraph",
				content: [
					{ type: "text", text: "A " },
					{ type: "note", attrs: { text: "B" } },
				],
			},
		]),
	).toBe("<p>A <b>B</b></p>");
});

test("leaves out empty paragraphs", () => {
	expect(render([{ type: "paragraph" }])).toBe("");
});

test("fails for blocks without a component", () => {
	expect(() => render([{ type: "unknown" }])).toThrow(
		'No component for rich text block "unknown".',
	);
});
