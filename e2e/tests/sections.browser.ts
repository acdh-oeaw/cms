import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures.ts";

/** The headers of all sections, in order, with what is shown of their content while they are collapsed. */
function getSections(page: Page): Locator {
	return page.getByRole("group", { name: "Sections" }).getByRole("button", { name: /^Links \d/ });
}

async function addSection(page: Page, text: string): Promise<void> {
	await page.getByRole("button", { name: "Add section" }).click();
	await page.getByRole("menuitem", { name: "Links" }).click();
	await page.getByRole("button", { name: "Add link" }).last().click();
	await page.getByRole("textbox", { name: "Label" }).last().fill(text);
}

test("sections are moved, duplicated, and removed", async ({ editor }) => {
	await editor.goto("/admin/collections/pages/new");
	const sections = getSections(editor);

	await expect(editor.getByRole("button", { name: "Add section" })).toBeVisible();
	await addSection(editor, "One");
	await addSection(editor, "Two");
	await addSection(editor, "Three");

	/** New sections are expanded. */
	await expect(sections).toHaveText(["Links 1", "Links 2", "Links 3"]);
	await editor.getByRole("button", { name: "Collapse all" }).click();
	await expect(sections).toHaveText(["Links 1One", "Links 2Two", "Links 3Three"]);

	await editor.getByRole("button", { name: "Move Links 2 up" }).click();
	await expect(sections).toHaveText(["Links 1Two", "Links 2One", "Links 3Three"]);
	await expect(editor.getByText("Links 2 moved to position 1 of 3.")).toBeAttached();
	/** It cannot move up any further. */
	await expect(editor.getByRole("button", { name: "Move Links 1 down" })).toBeFocused();

	/** With the keyboard. */
	await editor.getByRole("button", { name: "Drag Links 1" }).focus();
	await editor.keyboard.press("Enter");
	const target = editor.getByRole("button", { name: "Move here, at the end" });
	await expect(async () => {
		await editor.keyboard.press("Tab");
		await expect(target).toBeFocused({ timeout: 100 });
	}).toPass();
	await editor.keyboard.press("Enter");
	await expect(sections).toHaveText(["Links 1One", "Links 2Three", "Links 3Two"]);
	await expect(editor.getByText("Links 1 moved to position 3 of 3.")).toBeAttached();

	/** The copy is new, so it is expanded, and the others stay as they are. */
	await editor.getByRole("button", { name: "Duplicate Links 1" }).click();
	await expect(sections).toHaveText(["Links 1One", "Links 2", "Links 3Three", "Links 4Two"]);
	await expect(
		editor.getByRole("textbox", { name: "Label" }).filter({ visible: true }),
	).toHaveValue("One");

	await editor.getByRole("button", { name: "Remove Links 1" }).click();
	await expect(sections).toHaveText(["Links 1", "Links 2Three", "Links 3Two"]);
});
