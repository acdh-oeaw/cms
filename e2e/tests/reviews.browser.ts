import {
	createNews,
	expect,
	getTitle,
	openEntry,
	publish,
	saveDraft,
	selectAction,
	test,
} from "./fixtures.ts";

test("a draft is sent back, changed, and approved", async ({
	contributor,
	editor,
	publishNews,
}) => {
	const entry = await publishNews(createNews({ title: "Before" }));

	await openEntry(contributor, entry);
	await getTitle(contributor).fill("Too long a title");
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText(/^Review requested at/)).toBeVisible();

	await openEntry(editor, entry);
	await expect(editor.getByText("Ready for review")).toBeVisible();
	await selectAction(editor, "Request changes");
	const dialog = editor.getByRole("dialog");
	await expect(dialog.getByRole("button", { name: "Request changes" })).toBeDisabled();
	await dialog.getByRole("textbox").fill("A shorter title, please.");
	await dialog.getByRole("button", { name: "Request changes" }).click();
	await expect(editor.getByText(/^Changes requested at/)).toBeVisible();

	await openEntry(contributor, entry);
	await expect(contributor.getByText("A shorter title, please.")).toBeVisible();
	await getTitle(contributor).fill("Short");
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText("A shorter title, please.")).toBeHidden();

	await openEntry(editor, entry);
	await selectAction(editor, "Approve");
	await expect(editor.getByText("Approved", { exact: true })).toBeVisible();

	/** The approval is only for what was reviewed. */
	await getTitle(editor).fill("Shorter");
	await saveDraft(editor);
	await expect(editor.getByText("Ready for review")).toBeVisible();
	await publish(editor);
});
