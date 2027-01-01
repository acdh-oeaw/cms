import type { Page } from "@playwright/test";

import { createNews, expect, getTitle, openEntry, saveDraft, test } from "./fixtures.ts";

/** What `next/link` does, e.g. on admin pages of the app itself. */
async function navigate(page: Page, url: string): Promise<void> {
	await page.evaluate((href) => {
		(window as unknown as { next: { router: { push: (href: string) => void } } }).next.router.push(
			href,
		);
	}, url);
	await expect(page).toHaveURL(url);
}

test("the editor shows the latest version when it is opened again without loading the document", async ({
	editor,
	contributor,
	publishNews,
}) => {
	const entry = await publishNews(createNews({ title: "Before" }));

	await openEntry(editor, entry);
	await editor.evaluate(() => {
		document.documentElement.dataset.loaded = "once";
	});
	await navigate(editor, "/admin/collections/news");
	await expect(editor.getByRole("heading", { level: 1, name: "News" })).toBeVisible();

	await openEntry(contributor, entry);
	await getTitle(contributor).fill("After");
	await saveDraft(contributor);

	await navigate(editor, entry.adminUrl);
	await expect(getTitle(editor)).toHaveValue("After");
	await expect(editor.locator("html")).toHaveAttribute("data-loaded", "once");

	/** It is based on the latest version, so there is nothing to merge. */
	await getTitle(editor).fill("After that");
	await saveDraft(editor);
	await expect(editor.getByText("someone else")).toHaveCount(0);
});
