import { createNews, expect, getTitle, openEntry, publish, test } from "./fixtures.ts";

test("comments are resolved, and stay when a draft is published", async ({
	contributor,
	editor,
	publishNews,
}) => {
	const entry = await publishNews(createNews({ title: "Before" }));

	await openEntry(contributor, entry);
	await contributor.getByRole("button", { name: "Comments" }).click();
	const theirs = contributor.getByRole("dialog");
	await theirs.getByRole("button", { name: /About/ }).click();
	await contributor.getByRole("option", { name: "Title", exact: true }).click();
	await theirs.getByRole("textbox", { name: "New comment" }).fill("Is this right?\nI am not sure.");
	await theirs.getByRole("button", { name: "Add comment" }).click();
	await expect(theirs.getByRole("listitem")).toContainText("I am not sure.");
	/** Commenting does not change the entry. */
	await expect(contributor.getByText("Unsaved changes")).toHaveCount(0);

	await openEntry(editor, entry);
	await getTitle(editor).fill("After");
	await publish(editor);
	await editor.reload();

	const button = editor.getByRole("button", { name: "Comments 1 open" });
	await button.click();
	const dialog = editor.getByRole("dialog");
	await expect(dialog.getByRole("listitem")).toContainText("connie");
	await dialog.getByRole("button", { name: "Resolve" }).click();
	await expect(dialog.getByText("No open comments.")).toBeVisible();

	/** The button which was focused is gone. */
	await editor.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);
	await expect(button).toHaveCount(0);
});

test("comments of others are only deleted by editors", async ({
	contributor,
	editor,
	publishNews,
}) => {
	const entry = await publishNews(createNews({ title: "Title" }));

	await openEntry(editor, entry);
	await editor.getByRole("button", { name: "Comments" }).click();
	const dialog = editor.getByRole("dialog");
	await dialog.getByRole("textbox", { name: "New comment" }).fill("Mine.");
	await dialog.getByRole("button", { name: "Add comment" }).click();
	await expect(dialog.getByRole("listitem")).toBeVisible();

	await openEntry(contributor, entry);
	await contributor.getByRole("button", { name: "Comments" }).click();
	const item = contributor.getByRole("dialog").getByRole("listitem");
	await expect(item.getByRole("button", { name: "Resolve" })).toBeVisible();
	await expect(item.getByRole("button", { name: "Delete" })).toHaveCount(0);

	await dialog.getByRole("button", { name: "Delete" }).click();
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await dialog.getByRole("button", { name: "Delete" }).click();
	await expect(dialog.getByRole("listitem")).toHaveCount(0);
	await editor.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);
});
