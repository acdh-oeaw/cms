import type { RichTextNode } from "../../../src/schema/rich-text.ts";

const link = { type: "link", attrs: { href: "/a" } };
const bold = { type: "bold" };

export const content: Array<RichTextNode> = [
	{
		type: "paragraph",
		content: [
			{ type: "text", text: "A", marks: [bold] },
			{ type: "text", text: "RIADNE, " },
			{ type: "text", text: "the ", marks: [link] },
			{ type: "text", text: "full", marks: [bold, link] },
			{ type: "text", text: " text", marks: [link] },
			{ type: "text", text: "." },
			{ type: "hardBreak" },
			{ type: "text", text: "B" },
		],
	},
	{
		type: "bulletList",
		content: [
			{
				type: "listItem",
				content: [{ type: "paragraph", content: [{ type: "text", text: "C" }] }],
			},
		],
	},
];
