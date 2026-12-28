import { randomUUID } from "node:crypto";

import { prerenderedUrl } from "../server/env.ts";
import { createNews, expect, getTitle, openEntry, saveDraft, test } from "./fixtures.ts";

test("finds entries, and keeps the filter in the url", async ({ editor, publishNews }) => {
	const word = randomUUID().slice(0, 8);
	const changed = await publishNews(createNews({ title: `Älter ${word}` }));
	await publishNews(createNews({ title: `Newer ${word}` }));

	await openEntry(editor, changed);
	await getTitle(editor).fill(`Älteste ${word}`);
	await saveDraft(editor);

	await editor.goto("/admin/collections/news");
	const main = editor.getByRole("main");
	const entries = main.getByRole("list").getByRole("link");
	const search = main.getByRole("searchbox", { name: "Search entries" });

	await search.fill(word);
	await expect(entries).toHaveCount(2);
	await expect(main.getByRole("status")).toContainText("2 of");
	await search.fill(`${word} alteste`);
	await expect(entries).toHaveCount(1);

	await search.fill(word);
	await main.getByRole("button", { name: /Show/ }).click();
	await editor.getByRole("option", { name: /^Unpublished changes/ }).click();
	await expect(entries).toHaveCount(1);
	await expect(editor).toHaveURL(`/admin/collections/news?q=${word}&status=changed`);

	await entries.click();
	await expect(getTitle(editor)).toHaveValue(`Älteste ${word}`);
	await editor.goBack();
	await expect(search).toHaveValue(word);
	await expect(entries).toHaveCount(1);

	/** The draft is translated to English only. */
	await main.getByRole("link", { name: "Deutsch", exact: true }).click();
	await expect(editor).toHaveURL(`/admin/collections/news?locale=de-AT&q=${word}&status=changed`);
	/** Shows all entries until it is hydrated. */
	await expect(entries).toHaveCount(1);
	await expect(entries).toContainText("Not translated");

	await search.fill("no such entry");
	await main.getByRole("button", { name: "Show all entries" }).click();
	await expect(search).toHaveValue("");
	await expect(search).toBeFocused();
	await expect(editor).toHaveURL("/admin/collections/news?locale=de-AT");
});

test.describe("with astro", () => {
	test.use({ baseURL: prerenderedUrl });

	test("the list is hydrated", async ({ editor }) => {
		await editor.goto("/admin/collections/news?q=ahead");
		const entries = editor.getByRole("main").getByRole("list").getByRole("link");
		await expect(entries).toHaveCount(1);
		await editor.getByRole("button", { name: "Clear search" }).click();
		await expect(entries).toHaveCount(2);
	});
});
