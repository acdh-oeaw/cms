import { createNews, expect, getTitle, openEntry, paragraph, test } from "./fixtures.ts";

test("shows what changed since an entry was published", async ({ editor, publishNews }) => {
	const link = [{ type: "link", attrs: { href: "entry:pages/about" } }];

	await openEntry(
		editor,
		await publishNews(
			createNews({ title: "Hello world", content: [paragraph("A link", link), paragraph("End.")] }),
		),
	);

	const button = editor.getByRole("button", { name: "Show changes" });
	await expect(button).toHaveCount(0);

	await getTitle(editor).fill("Hello wide world");
	const text = editor.locator(".ProseMirror p");
	await text.first().click();
	await editor.keyboard.type("See: ");
	await button.click();

	const dialog = editor.getByRole("dialog");
	await expect(dialog.getByRole("listitem").filter({ hasText: "Title" })).toContainText(
		"Hello wide world",
	);
	await expect(dialog.locator("ins", { hasText: "wide" })).toBeVisible();
	/** Links to entries have no url in the admin ui. */
	await expect(dialog.locator("del")).toContainText("A link (About)");
	/** Wherever in the paragraph the click put the cursor. */
	await expect(dialog.locator("ins", { hasText: "See:" })).toContainText("(About)");
	await expect(dialog.getByText("1 unchanged paragraph or block")).toBeVisible();
});
