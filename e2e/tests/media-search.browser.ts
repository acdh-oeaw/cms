import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { createNews, expect, openEntry, publish, test } from "./fixtures.ts";

/** A file of its own, since there is one library for all tests. */
function createImage() {
	const name = `map-${randomUUID().slice(0, 8)}`;

	return {
		name: `${name}.svg`,
		mimeType: "image/svg+xml",
		buffer: Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><title>${name}</title></svg>`,
		),
	};
}

/** Uploads an image, and describes it. The label, and a word of the alternative text, are only used once. */
async function addImage(page: Page, isTranslated = false) {
	const image = createImage();
	const id = randomUUID().slice(0, 8);
	const label = `Label ${id}`;
	const word = `Überblick${id}`;

	await page.goto("/admin/media");
	await page.waitForLoadState("networkidle");
	await page.locator("input[type=file]").setInputFiles(image);
	const files = page.getByRole("main").getByRole("list").getByRole("link");
	await files.filter({ hasText: image.name }).click();

	await page.getByRole("textbox", { name: /^Label/ }).fill(label);

	if (isTranslated) {
		await page.getByRole("button", { name: "Add translation" }).click();
	}

	await page.getByRole("textbox", { name: /^Alternative text/ }).fill(`Ein ${word} der Stadt.`);
	await publish(page);
	await page.reload();
	await expect(page.getByRole("heading", { level: 1 })).toContainText(label);

	return { image, label, word };
}

async function searchLibrary(
	page: Page,
	{ image, label, word }: Awaited<ReturnType<typeof addImage>>,
) {
	await page.goto("/admin/media");
	const search = page.getByRole("searchbox", { name: "Search files" });
	const file = page.getByRole("link", { name: label });

	for (const query of [label, image.name, word.replace("Ü", "u")]) {
		await search.fill(query);
		await expect(page.getByRole("status")).toHaveText(/^1 of \d+ files?$/);
		await expect(file).toBeVisible();
	}

	/** Still there after going back. */
	await expect(page).toHaveURL(/\?q=/);
	await file.click();
	await expect(page.getByRole("heading", { level: 1 })).toContainText(label);
	await page.goBack();
	await expect(page.getByRole("status")).toHaveText(/^1 of/);

	await search.fill("nothing at all");
	await expect(page.getByText("No files match.")).toBeVisible();
	await page.getByRole("button", { name: "Show all files" }).click();
	await expect(search).toBeFocused();
	await expect(file).toBeVisible();
}

test("files are found by label, and description", async ({ editor, publishNews }) => {
	const added = await addImage(editor, true);
	await searchLibrary(editor, added);

	await openEntry(editor, await publishNews(createNews({ title: "Media search" })));
	const field = editor.getByRole("group", { name: /^Cover image/ });
	await field.getByRole("button", { name: "Choose" }).click();
	const picker = editor.getByRole("dialog");
	await picker.getByRole("searchbox", { name: "Search the media library" }).fill(added.word);
	await expect(picker.getByRole("option")).toHaveCount(1);
	await picker.getByRole("option", { name: added.label }).click();
	await expect(field).toContainText(added.label);
});

test("uploaded files are shown, even if the search does not match them", async ({ editor }) => {
	await addImage(editor, true);
	await editor.goto("/admin/media?q=map");
	await editor.waitForLoadState("networkidle");
	await expect(editor.getByRole("status")).toHaveText(/^\d+ of/);

	const image = { ...createImage(), name: `winter-${randomUUID().slice(0, 8)}.svg` };
	await editor.locator("input[type=file]").setInputFiles(image);

	await expect(editor.getByRole("link", { name: image.name })).toBeVisible();
	await expect(editor).not.toHaveURL(/q=/);
});

test.describe("in vue", () => {
	test.use({ baseURL: nuxtUrl });

	test("files are found by label, and description", async ({ editor }) => {
		await searchLibrary(editor, await addImage(editor));
	});
});
