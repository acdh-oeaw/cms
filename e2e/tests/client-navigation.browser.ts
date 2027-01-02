import type { Page } from "@playwright/test";

import { createNews, expect, getTitle, openEntry, publish, saveDraft, test } from "./fixtures.ts";

/** What `next/link` does, e.g. on admin pages of the app itself. */
async function navigate(page: Page, url: string): Promise<void> {
	await page.evaluate((href) => {
		(window as unknown as { next: { router: { push: (href: string) => void } } }).next.router.push(
			href,
		);
	}, url);
	await expect(page).toHaveURL(url);
}

async function refresh(page: Page): Promise<void> {
	const response = page.waitForResponse((response) => response.request().headers().rsc === "1");
	await page.evaluate(() => {
		(window as unknown as { next: { router: { refresh: () => void } } }).next.router.refresh();
	});
	await (await response).finished();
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

test("unsaved changes are kept when the page is refreshed after something else was published", async ({
	editor,
	publishNews,
}) => {
	const entry = await publishNews(createNews({ title: "Before" }));
	const other = await publishNews(createNews({ title: "Other" }));

	await openEntry(editor, entry);
	await getTitle(editor).fill("Unsaved");

	const otherPage = await editor.context().newPage();
	await openEntry(otherPage, other);
	await getTitle(otherPage).fill("Other, changed");
	await publish(otherPage);
	await otherPage.close();

	await refresh(editor);
	/** Rendering what was loaded takes a moment, and nothing visible should change. */
	await editor.waitForTimeout(1000);
	await expect(getTitle(editor)).toHaveValue("Unsaved");
	await expect(editor.getByText("Unsaved changes")).toBeVisible();

	await saveDraft(editor);
	await editor.reload();
	await expect(getTitle(editor)).toHaveValue("Unsaved");
});
