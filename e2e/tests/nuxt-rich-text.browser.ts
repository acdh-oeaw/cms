import type { Locator, Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, saveDraft, test } from "./fixtures.ts";

/** Rich text, and images in the editor in vue. */
test.use({ baseURL: nuxtUrl });

const image = {
	name: "pixel.png",
	mimeType: "image/png",
	buffer: Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
		"base64",
	),
};

/** The text of the first section, without the ones in blocks. */
function getText(page: Page): Locator {
	return page.getByRole("textbox", { name: "Content" }).filter({ visible: true }).first();
}

function getToolbar(page: Page): Locator {
	return page
		.getByRole("toolbar", { name: "Content formatting" })
		.filter({ visible: true })
		.first();
}

async function createPage(page: Page, title: string, text: string): Promise<void> {
	await page.goto("/admin/collections/pages/new");
	await page.getByRole("textbox", { name: "Title" }).first().fill(title);
	await page.getByRole("button", { name: "Add section" }).click();
	await page.getByRole("menuitem", { name: "Text" }).click();
	await getText(page).click();
	await page.keyboard.type(text);
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page).not.toHaveURL(/\/new/);
	await expect(getText(page)).toContainText(text);
}

async function insert(page: Page, menu: string, item: string): Promise<void> {
	await getToolbar(page).getByRole("button", { name: menu, exact: true }).click();
	await page.getByRole("menuitem", { name: item, exact: true }).click();
}

async function openLinkForm(page: Page, toolbar = getToolbar(page)): Promise<Locator> {
	await toolbar.getByRole("button", { name: "Link", exact: true }).click();

	return page.getByRole("dialog", { name: "Link" });
}

test("text is formatted with the toolbar", async ({ editor }) => {
	await createPage(editor, "Formats", "Text.");
	const text = getText(editor);
	const toolbar = getToolbar(editor);
	const bold = toolbar.getByRole("button", { name: "Bold" });
	const undo = toolbar.getByRole("button", { name: "Undo" });
	const style = toolbar.getByRole("combobox", { name: "Text style" });

	await expect(undo).toBeDisabled();
	await text.click();
	await editor.keyboard.press("ControlOrMeta+a");
	await bold.click();
	await expect(text.locator("strong")).toHaveText("Text.");
	await expect(bold).toHaveAttribute("aria-pressed", "true");
	await expect(text).toBeFocused();
	await undo.click();
	await expect(text.locator("strong")).toHaveCount(0);
	await toolbar.getByRole("button", { name: "Redo" }).click();
	await expect(text.locator("strong")).toHaveCount(1);

	await text.getByText("Text.").click();
	await style.click();
	await editor.getByRole("option", { name: "Heading 3" }).click();
	await expect(text.getByRole("heading", { level: 3 })).toHaveText("Text.");
	await expect(text).toBeFocused();
	await expect(style).toContainText("Heading 3");
	await style.click();
	await editor.getByRole("option", { name: "Paragraph" }).click();
	await toolbar.getByRole("button", { name: "Bulleted list" }).click();
	await expect(text.getByRole("listitem")).toHaveText("Text.");

	await saveDraft(editor);
	await editor.reload();
	await expect(getText(editor).getByRole("listitem").locator("strong")).toHaveText("Text.");
});

test("links lead to urls, and entries", async ({ editor }) => {
	await createPage(editor, "Links", "Text.");
	const text = getText(editor);

	await text.click();
	await editor.keyboard.press("ControlOrMeta+a");
	let form = await openLinkForm(editor);
	const url = form.getByRole("textbox", { name: "Url" });
	await url.fill("javascript:alert(1)");
	await url.press("Enter");
	await expect(form).toContainText("Enter an http(s), mailto, tel, or relative url.");
	await url.fill("https://example.org");
	await url.press("Enter");
	await expect(form).toBeHidden();
	await expect(text.getByRole("link", { name: "Text." })).toHaveAttribute(
		"href",
		"https://example.org",
	);
	/** The form of the link is not the one of the entry. */
	await expect(editor.getByText(/^Draft saved at/)).toHaveCount(0);

	form = await openLinkForm(editor);
	await expect(url).toHaveValue("https://example.org");
	await form.getByRole("button", { name: "Remove link" }).click();
	await expect(text.getByRole("link")).toHaveCount(0);

	/** Without a selection, the title of the entry is inserted. */
	await text.press("ControlOrMeta+End");
	await text.press("Enter");
	form = await openLinkForm(editor);
	await form.getByRole("combobox", { name: "Link to" }).click();
	await editor.getByRole("option", { name: "Pages" }).click();
	await form.getByRole("button", { name: "Apply" }).click();
	await expect(form).toContainText("Choose an entry.");
	await form.getByRole("combobox", { name: "Entry" }).fill("About");
	await editor.getByRole("option", { name: "About" }).click();
	const heading = form.getByRole("textbox", { name: "Heading ID (optional)" });
	await heading.fill("two words");
	await form.getByRole("button", { name: "Apply" }).click();
	await expect(form).toContainText("Enter an ID without spaces.");
	await heading.fill("#intro");
	await form.getByRole("button", { name: "Apply" }).click();
	await expect(text.getByRole("link", { name: "About" })).toHaveAttribute(
		"href",
		"entry:pages/about#intro",
	);
	await saveDraft(editor);
});

test("tables, and blocks, are inserted", async ({ editor }) => {
	await createPage(editor, "Blocks", "One");
	const text = getText(editor);
	const toolbar = getToolbar(editor);

	await text.getByText("One", { exact: true }).click();
	await insert(editor, "Table", "Insert table");
	await expect(text.getByRole("row")).toHaveCount(3);
	/** Cells only have text. */
	await expect(toolbar.getByRole("button", { name: "Quote" })).toBeDisabled();
	await insert(editor, "Table", "Add row below");
	await expect(text.getByRole("row")).toHaveCount(4);
	await insert(editor, "Table", "Delete table");
	await expect(text.getByRole("table")).toHaveCount(0);

	/** Shows its form right away. */
	await text.getByText("One", { exact: true }).click();
	await insert(editor, "Insert", "Callout");
	const callout = text.getByRole("textbox", { name: "Text" });
	await callout.click();
	await editor.keyboard.type("Careful");
	await expect(callout).toHaveValue("Careful");
	/** The form is a component of the app. */
	await text.getByRole("button", { name: "Warning" }).click();
	await expect(text.getByRole("button", { name: "Warning" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(callout).toHaveValue("Careful");

	await text.getByText("One", { exact: true }).click();
	await editor.keyboard.press("End");
	await insert(editor, "Insert", "Button");
	const form = editor.getByRole("dialog", { name: "Button" });
	const label = form.getByRole("textbox", { name: "Label" });
	await expect(label).toBeFocused();
	await label.fill("Read more");
	await form.getByRole("textbox", { name: "Url" }).fill("/about");
	await form.getByRole("textbox", { name: "Url" }).press("Enter");
	await expect(form).toBeHidden();
	/** Continues after the block. */
	await expect(text).toBeFocused();
	await editor.keyboard.type(" After");
	await expect(text.getByRole("button", { name: "Button: Read more" })).toBeVisible();
	await expect(text.locator("p").first()).toContainText("After");

	await saveDraft(editor);
	await editor.reload();
	/** Collapsed, with the preview of the app. */
	await expect(text.getByText("Important: Careful")).toBeVisible();
	await text.getByRole("button", { name: "Remove Callout" }).click();
	await expect(text.getByRole("button", { name: /^Callout/ })).toHaveCount(0);
	await toolbar.getByRole("button", { name: "Undo" }).click();
	await expect(text.getByRole("button", { name: /^Callout/ })).toBeVisible();
});

test("text in a block has a toolbar, and links of its own", async ({ editor }) => {
	await createPage(editor, "Footnotes", "One");
	const text = getText(editor);
	await text.getByText("One", { exact: true }).click();
	await editor.keyboard.press("End");
	await insert(editor, "Insert", "Footnote");

	const form = editor.getByRole("dialog", { name: "Footnote" });
	const note = form.getByRole("textbox", { name: "Text" });
	await expect(note).toBeFocused();
	await editor.keyboard.type("Note");
	await editor.keyboard.press("ControlOrMeta+a");
	const toolbar = form.getByRole("toolbar", { name: "Text formatting" });
	await toolbar.getByRole("button", { name: "Italic" }).click();
	await expect(note.locator("em")).toHaveText("Note");
	const link = await openLinkForm(editor, toolbar);
	await link.getByRole("textbox", { name: "Url" }).fill("/about");
	await link.getByRole("textbox", { name: "Url" }).press("Enter");
	await expect(link).toBeHidden();
	await expect(form).toBeVisible();
	await expect(note.getByRole("link", { name: "Note" })).toHaveAttribute("href", "/about");
	await form.getByRole("button", { name: "Done" }).click();
	await expect(form).toBeHidden();

	/** Empty ones are not valid, which is shown in the text. */
	await insert(editor, "Insert", "Footnote");
	await form.getByRole("button", { name: "Done" }).click();
	await editor.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(editor.getByRole("main").getByRole("alert")).toHaveText(
		"Please fix the highlighted fields.",
	);
	await text.getByRole("button", { name: "Footnote", exact: true }).click();
	await expect(form.getByText("Must not be empty.")).toBeVisible();
	await form.getByRole("button", { name: "Remove" }).click();
	await expect(text.getByRole("button", { name: /^Footnote/ })).toHaveCount(1);
	await saveDraft(editor);
});

test("text moves along with its section", async ({ editor }) => {
	await createPage(editor, "Moved", "First");
	await editor.getByRole("button", { name: "Add section" }).click();
	await editor.getByRole("menuitem", { name: "Accordion" }).click();
	await editor.getByRole("button", { name: "Add item" }).click();
	const accordion = editor.getByRole("group", { name: "Items" });
	await accordion.getByRole("textbox", { name: "Title" }).fill("Question");
	await accordion.getByRole("textbox", { name: "Content" }).click();
	await editor.keyboard.type("Answer");
	await editor.getByRole("button", { name: "Duplicate Item 1" }).click();
	await accordion.getByRole("textbox", { name: "Content" }).last().click();
	await editor.keyboard.type("Other ");
	await editor.getByRole("button", { name: "Move Item 2 up" }).click();
	const contents = accordion.getByRole("textbox", { name: "Content" });
	await expect(contents).toHaveText([/Other/, "Answer"]);
	await editor.getByRole("button", { name: "Move Accordion 2 up" }).click();
	await expect(editor.getByRole("textbox", { name: "Content" })).toHaveText([
		/Other/,
		"Answer",
		"First",
	]);
	await saveDraft(editor);
	await editor.reload();
	await editor.getByRole("button", { name: "Expand all" }).first().click();
	await expect(getText(editor)).toBeVisible();
});

test("images are uploaded, and chosen", async ({ editor }) => {
	await editor.goto("/admin/collections/news/entries/hello-world");
	const field = editor.getByRole("group", { name: "Cover image (optional)" });
	await expect(field).toContainText("No image selected.");

	await field.getByRole("button", { name: "Choose" }).click();
	const picker = editor.getByRole("dialog", { name: "Choose cover image" });
	const input = picker.locator("input[type=file]");
	await input.setInputFiles({ ...image, name: "notes.txt", mimeType: "text/plain" });
	await expect(picker).toContainText("notes.txt: ");
	await input.setInputFiles(image);
	await expect(picker).toBeHidden();
	await expect(field).toContainText("pixel");

	await field.getByRole("button", { name: "Remove" }).click();
	await expect(field).toContainText("No image selected.");
	await field.getByRole("button", { name: "Choose" }).click();
	await picker.getByRole("searchbox", { name: "Search the media library" }).fill("nothing");
	await expect(picker).toContainText("No images found.");
	await picker.getByRole("searchbox", { name: "Search the media library" }).fill("pix");
	/** Does not save the entry. */
	await editor.keyboard.press("Enter");
	await picker.getByRole("option", { name: "pixel" }).click();
	await expect(picker).toBeHidden();
	await saveDraft(editor);
	await editor.reload();
	await expect(field).toContainText("pixel");
	await expect(getTitle(editor)).toBeVisible();
});

test("selected text becomes the label of a button", async ({ editor }) => {
	await createPage(editor, "Selection", "Register");
	const text = getText(editor);

	await text.getByText("Register").dblclick();
	await insert(editor, "Insert", "Button");
	const form = editor.getByRole("dialog", { name: "Button" });
	await expect(form.getByRole("textbox", { name: "Label" })).toHaveValue("Register");
	await editor.keyboard.press("Escape");
	await expect(text.getByRole("button", { name: "Button: Register" })).toBeVisible();

	await getToolbar(editor).getByRole("button", { name: "Undo" }).click();
	await expect(text.getByRole("button", { name: "Button: Register" })).toHaveCount(0);
	await expect(text).toContainText("Register");
});
