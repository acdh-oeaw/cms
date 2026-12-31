import type { Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, test } from "./fixtures.ts";

/** Also without a mouse: the tooltip is shown for the focused button. */
async function expectTooltips(editor: Page): Promise<void> {
	const bold = editor.getByRole("button", { name: "Bold", exact: true }).first();
	/** Not shown while typing, i.e. until the mouse moves. */
	await editor.mouse.move(1, 1);
	await bold.hover();
	await expect(editor.getByRole("tooltip", { name: "Bold" })).toBeVisible();
	await editor.mouse.move(0, 0);
	await expect(editor.getByRole("tooltip", { name: "Bold" })).toBeHidden();

	await editor.getByRole("button", { name: "Add author" }).click();
	const remove = editor.getByRole("button", { name: "Remove Author 1" });
	await editor.getByRole("button", { name: "Duplicate Author 1" }).focus();
	await editor.keyboard.press("Tab");
	await expect(remove).toBeFocused();
	await expect(editor.getByRole("tooltip", { name: "Remove Author 1" })).toBeVisible();
	await editor.keyboard.press("Enter");
	await expect(remove).toHaveCount(0);
	await expect(editor.getByRole("tooltip", { name: "Remove Author 1" })).toHaveCount(0);
}

async function expectIdAfterTitle(editor: Page): Promise<void> {
	const title = getTitle(editor);
	const id = editor.getByRole("textbox", { name: "Id", exact: true });

	await title.fill("Hello world");
	await expect(id).toHaveValue("hello-world");
	const titleBox = (await title.boundingBox())!;
	const idBox = (await id.boundingBox())!;
	const contentBox = (await editor
		.locator('[data-field$="content"] [contenteditable]')
		.first()
		.boundingBox())!;
	expect(idBox.y).toBeGreaterThan(titleBox.y);
	expect(idBox.y).toBeLessThan(contentBox.y);
}

for (const [name, baseURL] of [
	["react", undefined],
	["vue", nuxtUrl],
] as const) {
	test.describe(`with ${name}`, () => {
		if (baseURL != null) {
			test.use({ baseURL });
		}

		test("the id is below the title, and lists and buttons explain themselves", async ({
			editor,
		}) => {
			await editor.goto("/admin/collections/news/new");
			await expectIdAfterTitle(editor);
			await expect(editor.getByRole("group", { name: "Authors (optional)" })).toBeVisible();
			await expectTooltips(editor);
		});
	});
}
