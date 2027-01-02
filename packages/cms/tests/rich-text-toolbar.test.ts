import { expect, test } from "bun:test";

import { Editor } from "@tiptap/core";

import {
	applyLink,
	createRichTextExtensions,
	getLinkDraft,
	getRichTextToolbar,
	getRichTextToolbarState,
	getRichTextValue,
	getTableActions,
	insertBlock,
	runRichTextAction,
	runTableAction,
	setRichTextValue,
} from "../src/editor/public.ts";
import { type RichTextField, block, fields, optional } from "../src/schema/public.ts";

const quiz = block({ label: "Quiz", fields: { title: fields.text({ label: "Title" }) } });
const note = block({ label: "Note", fields: { text: fields.text({ label: "Text" }) } });

const field = fields.richText({
	label: "Content",
	marks: ["bold", "link"],
	nodes: ["heading", "bulletList", "table"],
	headingLevels: [2, 3],
	blocks: { quiz },
	inlineBlocks: { note },
	linkCollections: ["pages"],
}) as unknown as RichTextField;

const pages = [{ id: "about", label: "About us" }];

function createDocument(text: string) {
	const content = text !== "" ? [{ type: "text", text }] : undefined;

	return { type: "doc", content: [{ type: "paragraph", content }] };
}

/** Without a browser, so views are never created, and there is no history. */
function createEditor(text = "Hello", richText = field): Editor {
	const view = () => {
		throw new Error("Not rendered.");
	};

	return new Editor({
		element: null,
		extensions: createRichTextExtensions(richText, { block: view, inlineBlock: view }),
		content: createDocument(text),
	});
}

test("the toolbar has what the field allows", () => {
	expect(getRichTextToolbar(field)).toEqual({
		textStyles: ["paragraph", "heading-2", "heading-3"],
		marks: ["bold"],
		nodes: ["bulletList"],
		hasLinks: true,
		hasTables: true,
		hasHistory: true,
	});

	const caption = fields.richText({ label: "Caption", marks: ["italic"], nodes: [] });

	expect(getRichTextToolbar(caption as unknown as RichTextField)).toEqual({
		textStyles: [],
		marks: ["italic"],
		nodes: [],
		hasLinks: false,
		hasTables: false,
		hasHistory: false,
	});
});

test("the state follows the selection", () => {
	const editor = createEditor();

	expect(getRichTextToolbarState(editor, field)).toMatchObject({
		textStyle: "paragraph",
		active: { bold: false },
		disabled: { bulletList: false },
	});

	editor.commands.selectAll();
	runRichTextAction(editor, "bold");

	expect(getRichTextToolbarState(editor, field).active.bold).toBe(true);
});

test("only inline blocks can be inserted in a table", () => {
	const editor = createEditor();
	const getNames = () => getRichTextToolbarState(editor, field).blocks.map(({ name }) => name);

	expect(getNames()).toEqual(["quiz", "note"]);
	expect(getTableActions(false)).toEqual(["insert"]);

	runTableAction(editor, "insert");

	expect(getRichTextToolbarState(editor, field)).toMatchObject({
		isInTable: true,
		disabled: { bulletList: true },
	});
	expect(getNames()).toEqual(["note"]);
	expect(getTableActions(true)).not.toContain("insert");

	runTableAction(editor, "delete");
	expect(getRichTextToolbarState(editor, field).isInTable).toBe(false);
});

test("inserts blocks with default values, and shows their form", () => {
	const editor = createEditor();

	insertBlock(editor, field, "quiz");

	expect(editor.getJSON().content).toContainEqual({ type: "quiz", attrs: { title: "" } });
	expect((editor.storage as unknown as { quiz: unknown }).quiz).toEqual({ openNext: true });
});

function getContent(editor: Editor): Array<unknown> {
	return (editor.getJSON().content ?? []).map(({ type, content }) => [
		type,
		...(content ?? []).map((node) => ("text" in node ? node.text : [node.type, node.attrs])),
	]);
}

test("selected text becomes the text of an inline block", () => {
	const editor = createEditor("Read more here");

	/** With the space after the word, which stays. */
	editor.commands.setTextSelection({ from: 6, to: 11 });
	insertBlock(editor, field, "note");

	expect(getContent(editor)).toEqual([["paragraph", "Read ", ["note", { text: "more" }], " here"]]);
});

test("selected text is kept if it does not fit in the block", () => {
	const answers = block({
		label: "Answers",
		fields: {
			url: fields.url({ label: "Url" }),
			answers: fields.array(fields.text({ label: "Answer" }), { label: "Answers" }),
			hint: fields.text({ label: "Hint" }),
		},
	});
	const richText = fields.richText({
		label: "Content",
		marks: [],
		nodes: ["table"],
		blocks: { quiz },
		inlineBlocks: { answers, note },
	}) as unknown as RichTextField;

	const withList = createEditor("Read more here", richText);
	withList.commands.setTextSelection({ from: 6, to: 10 });
	insertBlock(withList, richText, "answers");
	expect(getContent(withList)).toEqual([
		["paragraph", "Read more", ["answers", answers.defaultValue()], " here"],
	]);

	const withBlock = createEditor("Read more here", richText);
	withBlock.commands.selectAll();
	insertBlock(withBlock, richText, "quiz");
	expect(getContent(withBlock).slice(0, 2)).toEqual([["paragraph", "Read more here"], ["quiz"]]);

	const paragraphs = createEditor("", richText);
	paragraphs.commands.setContent({
		type: "doc",
		content: ["One", "Two"].map((text) => createDocument(text).content[0]!),
	});
	paragraphs.commands.setTextSelection({ from: 2, to: 8 });
	insertBlock(paragraphs, richText, "note");
	expect(getContent(paragraphs)).toEqual([
		["paragraph", "One"],
		["paragraph", "Tw", ["note", { text: "" }], "o"],
	]);

	/** Another inline block in the selection would be lost. */
	const nested = createEditor("One", richText);
	insertBlock(nested, richText, "note");
	nested.commands.setTextSelection({ from: 1, to: 5 });
	insertBlock(nested, richText, "note");
	expect(JSON.stringify(nested.getJSON()).match(/"note"/g)).toHaveLength(2);
	expect(nested.getText()).toContain("One");

	const all = createEditor("One", richText);
	all.commands.selectAll();
	insertBlock(all, richText, "answers");
	expect(JSON.stringify(all.getJSON())).toContain('"answers"');
	expect(all.getText()).toContain("One");

	/** Also if a block itself is selected. */
	const selected = createEditor("", richText);
	insertBlock(selected, richText, "quiz");
	selected.commands.setNodeSelection(0);
	insertBlock(selected, richText, "quiz");
	expect(JSON.stringify(selected.getJSON()).match(/"quiz"/g)).toHaveLength(2);
});

test("says what is wrong with a link, and changes nothing", () => {
	const editor = createEditor();
	const draft = getLinkDraft(editor);
	const before = editor.getJSON();

	expect(draft).toEqual({ collection: undefined, href: "", entryId: undefined, hash: "" });
	expect(applyLink(editor, { ...draft, href: "javascript:alert(1)" }, [])).toEqual({
		field: "href",
		code: "invalid-url",
	});
	expect(applyLink(editor, { ...draft, collection: "pages", entryId: "gone" }, pages)).toEqual({
		field: "entry",
		code: "entry-required",
	});
	expect(
		applyLink(editor, { ...draft, collection: "pages", entryId: "about", hash: "a b" }, pages),
	).toEqual({ field: "hash", code: "invalid-hash" });
	expect(editor.getJSON()).toEqual(before);
});

test("links the selection, or inserts the title of the entry, and reads the link again", () => {
	const editor = createEditor();
	const draft = { collection: "pages", href: "", entryId: "about", hash: "#intro" };

	editor.commands.selectAll();
	expect(applyLink(editor, draft, pages)).toBeUndefined();
	expect(editor.getText()).toBe("Hello");
	expect(getLinkDraft(editor)).toEqual({ ...draft, hash: "intro" });

	const empty = createEditor("");
	expect(applyLink(empty, draft, pages)).toBeUndefined();
	expect(empty.getText()).toBe("About us");
});

test("a value from outside is not reported, and not part of the history", () => {
	const editor = createEditor();
	const changes: Array<unknown> = [];
	let updates = 0;
	editor.on("update", () => {
		updates += 1;
	});
	editor.on("transaction", ({ transaction }) => {
		changes.push(transaction.getMeta("addToHistory"));
	});

	/** The same content, in another object. */
	setRichTextValue(editor, editor.getJSON());
	expect(changes).toEqual([]);

	setRichTextValue(editor, createDocument("Changed"));
	expect(editor.getText()).toBe("Changed");
	expect(changes).toEqual([false]);
	expect(updates).toBe(0);
});

test("an optional field without content has no value", () => {
	const empty = optional(fields.richText({ label: "Text" })) as unknown as RichTextField;

	expect(getRichTextValue(createEditor(" ", empty), empty)).toBeUndefined();
	expect(getRichTextValue(createEditor("a", empty), empty)).toMatchObject(createDocument("a"));
});

test("cleared optional fields of a block do not get their default value again", () => {
	const callout = block({
		label: "Callout",
		fields: {
			text: fields.text({ label: "Text" }),
			note: optional(fields.text({ label: "Note", defaultValue: "Default" })),
		},
	});
	const richText = fields.richText({ label: "Content", blocks: { callout } });
	const { schema } = createEditor("", richText as unknown as RichTextField);
	const node = schema.nodeFromJSON({ type: "callout", attrs: { text: "A" } });

	expect(node.attrs.note).toBeUndefined();
	expect(callout.defaultValue()).toEqual({ text: "", note: "Default" });
});
