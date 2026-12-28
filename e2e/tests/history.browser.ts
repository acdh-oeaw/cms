import {
	createNews,
	expect,
	getTitle,
	openEntry,
	publish,
	selectAction,
	test,
} from "./fixtures.ts";

test("restores an earlier version", async ({ editor, publishNews }) => {
	const entry = await publishNews(
		createNews({ title: "First", authors: ["jane-doe", "joe"] }),
		createNews({ title: "Second" }),
	);

	await openEntry(editor, entry);
	await selectAction(editor, "History");

	const dialog = editor.getByRole("dialog");
	const versions = dialog.getByRole("listitem");
	await expect(versions).toHaveCount(2);
	await expect(versions.first()).toContainText("Published now");

	await versions.last().getByRole("button").click();
	await expect(dialog.getByText(/do not exist anymore: People “joe”/)).toBeVisible();
	await dialog.getByRole("button", { name: "Restore in editor" }).click();

	await expect(dialog).toHaveCount(0);
	await expect(getTitle(editor)).toHaveValue("First");
	await expect(editor.getByText("Unsaved changes")).toBeVisible();
	await expect(editor.getByText(/Missing entry “joe”/)).toBeVisible();

	await publish(editor);
	await selectAction(editor, "History");
	await expect(versions).toHaveCount(3);
	await expect(versions.first()).toContainText("ed");
});

test("dialogs are closed with the keyboard", async ({ editor, publishNews }) => {
	await openEntry(
		editor,
		await publishNews(createNews({ title: "First" }), createNews({ title: "Second" })),
	);
	const dialog = editor.getByRole("dialog");

	await selectAction(editor, "History");
	await dialog.getByRole("listitem").last().getByRole("button").click();
	await dialog.getByRole("button", { name: "Back" }).click();
	await expect(dialog.getByRole("listitem")).toHaveCount(2);
	await editor.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);

	await getTitle(editor).fill("Third");

	for (const name of ["Show changes", "Comments"]) {
		const button = editor.getByRole("button", { name });
		await button.focus();
		await editor.keyboard.press("Enter");
		await expect(dialog).toBeVisible();
		await editor.keyboard.press("Escape");
		await expect(dialog).toHaveCount(0);
		await expect(button).toBeFocused();
	}
});
