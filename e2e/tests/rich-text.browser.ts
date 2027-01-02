import type { Locator, Page } from "@playwright/test";

import { createNews, expect, openEntry, paragraph, publish, test } from "./fixtures.ts";

function getText(page: Page): Locator {
	return page.getByRole("textbox", { name: "Content" });
}

function getToolbar(page: Page): Locator {
	return page.getByRole("toolbar", { name: "Content formatting" });
}

async function openLinkForm(page: Page): Promise<Locator> {
	await getToolbar(page).getByRole("button", { name: "Link", exact: true }).click();

	/** The one for the type of the link is named "Link to", and shortly stays open. */
	return page.getByRole("dialog", { name: "Link", exact: true });
}

async function insert(page: Page, menu: string, item: string): Promise<void> {
	await getToolbar(page).getByRole("button", { name: menu, exact: true }).click();
	await page.getByRole("menuitem", { name: item, exact: true }).click();
}

test("text is formatted with the toolbar", async ({ editor, publishNews }) => {
	await openEntry(editor, await publishNews(createNews({ title: "Formats" })));
	const text = getText(editor);
	const toolbar = getToolbar(editor);
	const bold = toolbar.getByRole("button", { name: "Bold" });
	const undo = toolbar.getByRole("button", { name: "Undo" });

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

	await toolbar.getByRole("button", { name: /Text style/ }).click();
	await editor.getByRole("option", { name: "Heading 3" }).click();
	await expect(text.getByRole("heading", { level: 3 })).toHaveText("Text.");
	/** Everything was selected, which includes the empty paragraph that is added after a heading. */
	await text.getByText("Text.").click();
	await expect(toolbar.getByRole("button", { name: /Text style/ })).toContainText("Heading 3");
	await toolbar.getByRole("button", { name: /Text style/ }).click();
	await editor.getByRole("option", { name: "Paragraph" }).click();

	await toolbar.getByRole("button", { name: "Bulleted list" }).click();
	await expect(text.getByRole("listitem")).toHaveText("Text.");
	await toolbar.getByRole("button", { name: "Bulleted list" }).click();
	await toolbar.getByRole("button", { name: "Quote" }).click();
	await expect(text.locator("blockquote")).toHaveText("Text.");
});

test("links lead to urls, and entries", async ({ editor, publishNews }) => {
	await openEntry(editor, await publishNews(createNews({ title: "Links" })));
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
	await expect(form.getByRole("textbox", { name: "Url" })).toHaveValue("https://example.org");
	await form.getByRole("button", { name: "Remove link" }).click();
	await expect(text.getByRole("link")).toHaveCount(0);

	/** Without a selection, the title of the entry is inserted. */
	await text.press("ControlOrMeta+End");
	await text.press("Enter");
	form = await openLinkForm(editor);
	await form.getByRole("button", { name: /Link to/ }).click();
	await editor.getByRole("option", { name: "Pages" }).click();
	await form.getByRole("button", { name: "Apply" }).click();
	await expect(form).toContainText("Choose an entry.");
	await form.getByRole("combobox", { name: "Entry" }).fill("About");
	await editor.getByRole("option", { name: /About/ }).first().click();
	const heading = form.getByRole("textbox", { name: "Heading ID (optional)" });
	await heading.fill("two words");
	await form.getByRole("button", { name: "Apply" }).click();
	await expect(form).toContainText("Enter an ID without spaces.");
	await heading.fill("#intro");
	await form.getByRole("button", { name: "Apply" }).click();
	await expect(text.getByRole("link", { name: /About/ })).toHaveAttribute(
		"href",
		"entry:pages/about#intro",
	);

	await publish(editor);
});

test("tables, and blocks, are inserted", async ({ editor, publishNews }) => {
	await openEntry(
		editor,
		await publishNews(
			createNews({ title: "Blocks", content: [paragraph("One"), paragraph("Two")] }),
		),
	);
	const text = getText(editor);
	const toolbar = getToolbar(editor);

	await text.getByText("One").click();
	await insert(editor, "Table", "Insert table");
	await expect(text.getByRole("row")).toHaveCount(3);
	/** Cells only have text. */
	await expect(toolbar.getByRole("button", { name: "Quote" })).toBeDisabled();
	await toolbar.getByRole("button", { name: "Insert", exact: true }).click();
	await expect(editor.getByRole("menuitem")).toHaveText(["Button"]);
	await editor.keyboard.press("Escape");

	await insert(editor, "Table", "Add row below");
	await expect(text.getByRole("row")).toHaveCount(4);
	await insert(editor, "Table", "Delete column");
	await expect(text.getByRole("row").first().getByRole("columnheader")).toHaveCount(2);
	await insert(editor, "Table", "Delete table");
	await expect(text.getByRole("table")).toHaveCount(0);

	/** Shows its form right away. */
	await text.getByText("Two").click();
	await insert(editor, "Insert", "Callout");
	await text.getByRole("textbox", { name: "Text" }).fill("Careful");
	await expect(text.getByRole("textbox", { name: "Text" })).toHaveValue("Careful");

	await text.getByText("Two").click();
	await insert(editor, "Insert", "Button");
	const form = editor.getByRole("dialog", { name: "Button" });
	await form.getByRole("textbox", { name: "Label" }).fill("Read more");
	await form.getByRole("button", { name: "Done" }).click();
	await expect(text.getByRole("button", { name: "Button: Read more" })).toBeVisible();
});

test("selected text becomes the label of a button", async ({ editor, publishNews }) => {
	await openEntry(
		editor,
		await publishNews(createNews({ title: "Selection", content: [paragraph("Register")] })),
	);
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
