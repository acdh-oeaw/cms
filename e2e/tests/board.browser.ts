import { randomUUID } from "node:crypto";

import type { Locator, Page } from "@playwright/test";

import { createNews, expect, getTitle, openEntry, test } from "./fixtures.ts";

/** The board is a page of the example app, which only uses what the package exports. */

function getCard(page: Page, column: string, title: string): Locator {
	return page.getByRole("region", { name: column }).getByRole("row", { name: title });
}

/** Where a card can be dropped, in the order of the tab key: these are only there while it is dragged. */
function getDropTarget(page: Page, column: string): Locator {
	return page.getByRole("button", { name: `Drop on ${column}`, exact: true });
}

async function pickUp(page: Page, card: Locator): Promise<void> {
	const button = card.getByRole("button", { name: /^Drag/ });

	/** Has no effect until the page is interactive. */
	await expect(async () => {
		await button.focus();
		await page.keyboard.press("Enter");
		await expect(getDropTarget(page, "Draft")).toBeVisible({ timeout: 1000 });
	}).toPass();
}

async function dropOn(page: Page, column: string): Promise<void> {
	const target = getDropTarget(page, column);

	await expect(async () => {
		await page.keyboard.press("Tab");
		await expect(target).toBeFocused({ timeout: 100 });
	}).toPass();
	await page.keyboard.press("Enter");
}

test("cards are moved with the keyboard, as far as the role allows", async ({
	contributor,
	editor,
	publishNews,
}) => {
	const entry = await publishNews(createNews({ title: "Before" }));
	/** Other tests leave drafts on the board too. */
	const title = `Card ${randomUUID().slice(0, 8)}`;

	await openEntry(contributor, entry);
	await getTitle(contributor).fill(title);
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText(/^Review requested at/)).toBeVisible();

	/** Contributors can only take back what they asked for. */
	await contributor.goto("/admin/board");
	await pickUp(contributor, getCard(contributor, "In review", title));
	await expect(getDropTarget(contributor, "Approved")).toHaveCount(0);
	await expect(getDropTarget(contributor, "Published")).toHaveCount(0);
	await contributor.keyboard.press("Escape");
	await expect(getCard(contributor, "In review", title)).toBeVisible();

	await editor.goto("/admin/board");
	await pickUp(editor, getCard(editor, "In review", title));
	await dropOn(editor, "Approved");
	await expect(getCard(editor, "Approved", title)).toContainText(/approved by ed/i);

	await pickUp(editor, getCard(editor, "Approved", title));
	await dropOn(editor, "Published");
	const dialog = editor.getByRole("alertdialog");
	await expect(dialog).toContainText(title);
	await dialog.getByRole("button", { name: "Publish" }).click();
	await expect(getCard(editor, "Published", title)).toBeVisible();

	/** Not only on the board. */
	await editor.goto(entry.siteUrl);
	await expect(editor.getByRole("heading", { name: title })).toBeVisible();
});

test("a card is sent back with a note", async ({ contributor, editor, publishNews }) => {
	const entry = await publishNews(createNews({ title: "Before" }));
	const title = `Card ${randomUUID().slice(0, 8)}`;

	await openEntry(contributor, entry);
	await getTitle(contributor).fill(title);
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText(/^Review requested at/)).toBeVisible();

	await editor.goto("/admin/board");
	await pickUp(editor, getCard(editor, "In review", title));
	await dropOn(editor, "Draft");
	const dialog = editor.getByRole("dialog");
	await dialog.getByRole("textbox").fill("A shorter title, please.");
	await dialog.getByRole("button", { name: "Request changes" }).click();
	await expect(getCard(editor, "Draft", title)).toContainText("A shorter title, please.");

	await openEntry(contributor, entry);
	await expect(contributor.getByText("A shorter title, please.")).toBeVisible();
});
