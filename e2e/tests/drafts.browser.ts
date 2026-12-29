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

test("the sitemap has what is published, in the languages it is translated to", async ({
	publishNews,
	request,
}) => {
	const { siteUrl } = await publishNews(createNews({ title: "Only in English" }));

	await expect.poll(async () => (await request.get("/sitemap.xml")).text()).toContain(siteUrl);

	const sitemap = await (await request.get("/sitemap.xml")).text();
	expect(sitemap).not.toContain(siteUrl.replace("/en/", "/de/"));
	expect(sitemap).toContain("/de/news<");
});

test("contributors save drafts, but cannot publish", async ({ contributor, publishNews }) => {
	await openEntry(contributor, await publishNews(createNews({ title: "Before" })));
	await getTitle(contributor).fill("After");
	await saveDraft(contributor);

	await expect(contributor.getByRole("button", { name: "Request review" })).toBeVisible();
	await expect(contributor.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
});

test("a new entry does not replace one with the same id", async ({ editor, publishNews }) => {
	const entry = await publishNews(createNews({ title: "Taken" }));

	await editor.goto("/admin/collections/news/new");
	/** The id is derived from the title. */
	await getTitle(editor).fill(entry.siteUrl.split("/").at(-1)!);
	await editor.getByRole("button", { name: "Save draft" }).click();
	await expect(editor.getByText("There already is an entry with this id.")).toBeVisible();

	await openEntry(editor, entry);
	await expect(getTitle(editor)).toHaveValue("Taken");
});
