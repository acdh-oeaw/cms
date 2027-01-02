import { createNews, expect, getTitle, openEntry, publish, saveDraft, test } from "./fixtures.ts";

test("previews show drafts for signed-in users only", async ({ editor, publishNews }) => {
	const published = `Published ${String(Date.now())}`;
	const draft = `Draft ${String(Date.now())}`;
	const entry = await publishNews(createNews({ title: published }));

	await openEntry(editor, entry);
	await getTitle(editor).fill(draft);
	await saveDraft(editor);

	const page = await editor.context().newPage();
	const item = (title: string) => page.getByRole("link", { name: title });
	const heading = (title: string) => page.getByRole("heading", { name: title });

	await page.goto(`/api/cms/preview?returnTo=${entry.siteUrl}`);
	await expect(heading(draft)).toBeVisible();
	await expect(page.getByRole("status")).toContainText("Preview");
	await page.goto("/en/news");
	await expect(item(draft)).toBeVisible();

	/** Draft mode stays on, e.g. when a session expires. */
	const cookies = await page.context().cookies();
	await page.context().clearCookies({ name: /session/ });
	expect((await page.context().cookies()).map(({ name }) => name)).toContain("__prerender_bypass");

	await page.goto(entry.siteUrl);
	await expect(heading(published)).toBeVisible();
	await expect(page.getByRole("status")).toHaveCount(0);
	await page.goto("/en/news");
	await expect(item(published)).toBeVisible();
	await expect(item(draft)).toHaveCount(0);

	await page.context().addCookies(cookies);
	await publish(editor);
	await page.context().clearCookies();

	await page.goto("/en/news");
	await expect(item(draft)).toBeVisible();
	await expect(item(published)).toHaveCount(0);
});
