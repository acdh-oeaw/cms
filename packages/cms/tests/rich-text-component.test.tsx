import { expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";

import { RichText } from "../src/components/rich-text.tsx";
import VueRichText from "../src/nuxt/rich-text.ts";
import { type RichTextNode, groupMarks } from "../src/schema/rich-text.ts";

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

const cell = (type: string, ...texts: Array<string>) => {
	return {
		type,
		content: texts.map((text) => {
			return { type: "paragraph", content: text !== "" ? [{ type: "text" as const, text }] : [] };
		}),
	};
};

test("renders tables with header rows and columns", () => {
	expect(
		render([
			{
				type: "table",
				content: [
					{ type: "tableRow", content: [cell("tableHeader", "A"), cell("tableHeader", "B")] },
					{ type: "tableRow", content: [cell("tableHeader", "C"), cell("tableCell", "")] },
					{ type: "tableRow", content: [cell("tableHeader", "D"), cell("tableCell", "E", "F")] },
				],
			},
		]),
	).toBe(
		'<table><thead><tr><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody><tr><th scope="row">C</th><td></td></tr><tr><th scope="row">D</th><td><p>E</p><p>F</p></td></tr></tbody></table>',
	);
});

test("renders tables without a header", () => {
	expect(
		render([{ type: "table", content: [{ type: "tableRow", content: [cell("tableCell", "A")] }] }]),
	).toBe("<table><tbody><tr><td>A</td></tr></tbody></table>");
});

test("leaves out empty paragraphs", () => {
	expect(render([{ type: "paragraph" }])).toBe("");
});

test("fails for blocks without a component", () => {
	expect(() => render([{ type: "unknown" }])).toThrow(
		'No component for rich text block "unknown".',
	);
});

const text = (value: string, ...marks: Array<string>) => {
	return {
		type: "text" as const,
		text: value,
		marks: marks.map((mark) => {
			return mark.startsWith("/") ? { type: "link", attrs: { href: mark } } : { type: mark };
		}),
	};
};

const paragraph = (...content: Array<RichTextNode>) => {
	return { type: "paragraph", content };
};

/** Vue adds comments around lists of nodes. */
async function renderVue(content: ReadonlyArray<RichTextNode>) {
	return (await renderToString(h(VueRichText, { value: content }))).replaceAll(/<!--.*?-->/g, "");
}

test.each<{ name: string; content: Array<RichTextNode>; html: string }>([
	{
		name: "renders a link with partly formatted text as one link",
		content: [paragraph(text("a ", "/a"), text("b", "/a", "bold"), text(" c", "/a"))],
		html: '<p><a href="/a">a <strong>b</strong> c</a></p>',
	},
	{
		name: "renders links around other marks, whatever their order",
		content: [paragraph(text("a", "bold", "/a"), text("b", "/a"))],
		html: '<p><a href="/a"><strong>a</strong>b</a></p>',
	},
	{
		name: "keeps links to different urls, and links with text in between, apart",
		content: [paragraph(text("a", "/a"), text("b", "/b"), text("c"), text("d", "/b"))],
		html: '<p><a href="/a">a</a><a href="/b">b</a>c<a href="/b">d</a></p>',
	},
	{
		name: "groups nested marks",
		content: [paragraph(text("a", "italic"), text("b", "italic", "bold"), text("c", "bold"))],
		html: "<p><em>a<strong>b</strong></em><strong>c</strong></p>",
	},
	{
		name: "leaves out unknown marks",
		content: [paragraph(text("a", "unknown"), text("b", "unknown", "bold"))],
		html: "<p>a<strong>b</strong></p>",
	},
	{
		name: "renders list items with one paragraph without it",
		content: [
			{
				type: "bulletList",
				content: [
					{ type: "listItem", content: [paragraph(text("a"))] },
					{
						type: "listItem",
						content: [
							paragraph(text("b")),
							{
								type: "bulletList",
								content: [{ type: "listItem", content: [paragraph(text("c"))] }],
							},
						],
					},
					{ type: "listItem", content: [paragraph(text("d")), paragraph(text("e"))] },
				],
			},
		],
		html: "<ul><li>a</li><li>b<ul><li>c</li></ul></li><li><p>d</p><p>e</p></li></ul>",
	},
])("$name", async ({ content, html }) => {
	expect(render(content)).toBe(html);
	expect(await renderVue(content)).toBe(html);
});

test("does not change the content when grouping marks", () => {
	const nodes = [text("a", "bold", "/a")];

	groupMarks(nodes);

	expect(nodes).toEqual([text("a", "bold", "/a")]);
});

const withComponents: Array<RichTextNode> = [
	{ type: "heading", attrs: { level: 3, id: "a" }, content: [text("A")] },
	{ type: "codeBlock", attrs: { language: "js" }, content: [text("b()")] },
	{ type: "codeBlock", attrs: { language: null }, content: [text("c")] },
	{
		type: "bulletList",
		content: [{ type: "listItem", content: [paragraph(text("d", "/d", "bold"))] }],
	},
];

test("renders ids of headings, and the language of code blocks", async () => {
	const html =
		'<h3 id="a">A</h3><pre><code class="language-js">b()</code></pre><pre><code>c</code></pre><ul><li><a href="/d"><strong>d</strong></a></li></ul>';

	expect(render(withComponents)).toBe(html);
	expect(await renderVue(withComponents)).toBe(html);
});

test("renders headings, code blocks, and links with components", async () => {
	const html =
		'<h4 id="a">A</h4><code>js: b()</code><code>none: c</code><ul><li><a href="/d" class="link"><strong>d</strong></a></li></ul>';

	expect(
		renderToStaticMarkup(
			<RichText
				value={withComponents}
				components={{
					heading: ({ level, id, children }) => {
						const Heading = `h${String(level + 1)}` as "h2";

						return <Heading id={id}>{children}</Heading>;
					},
					codeBlock: ({ code, language = "none" }) => <code>{`${language}: ${code}`}</code>,
					link: ({ href, children }) => (
						<a href={href} className="link">
							{children}
						</a>
					),
				}}
			/>,
		),
	).toBe(html);

	const components = {
		heading: defineComponent({
			props: { level: { type: Number, required: true }, id: String },
			setup: (props, { slots }) => {
				return () => h(`h${String(props.level + 1)}`, { id: props.id }, slots.default?.());
			},
		}),
		codeBlock: defineComponent({
			props: { code: String, language: { type: String, default: "none" } },
			setup: (props) => () => h("code", `${props.language}: ${String(props.code)}`),
		}),
		link: defineComponent({
			props: { href: String },
			setup: (props, { slots }) => {
				return () => h("a", { href: props.href, class: "link" }, slots.default?.());
			},
		}),
	};
	const vue = await renderToString(h(VueRichText, { value: withComponents, components }));

	expect(vue.replaceAll(/<!--.*?-->/g, "")).toBe(html);
});
