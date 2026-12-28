import { createNews, expect, getTitle, openEntry, publish, saveDraft, test } from "./fixtures.ts";

test("a draft is only on the site once it is published", async ({ editor, publishNews }) => {
	const entry = await publishNews(createNews({ title: "Before" }));

	await openEntry(editor, entry);
	await getTitle(editor).fill("After");
	await saveDraft(editor);

	await editor.goto(entry.siteUrl);
	await expect(editor.getByRole("heading", { name: "Before" })).toBeVisible();

	await openEntry(editor, entry);
	await expect(getTitle(editor)).toHaveValue("After");
	await publish(editor);

	await editor.goto(entry.siteUrl);
	await expect(editor.getByRole("heading", { name: "After" })).toBeVisible();
});

test("contributors save drafts, but cannot publish", async ({ contributor, publishNews }) => {
	await openEntry(contributor, await publishNews(createNews({ title: "Before" })));
	await getTitle(contributor).fill("After");
	await saveDraft(contributor);

	await expect(contributor.getByRole("button", { name: "Request review" })).toBeVisible();
	await expect(contributor.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
});
