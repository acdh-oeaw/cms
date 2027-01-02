import type { Locator, Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { createNews, expect, getTitle, openEntry, selectAction, test } from "./fixtures.ts";

/** Lists what is left to do, with buttons which lead there. */
function getHint(page: Page): Locator {
	return page.getByText(/^Before you can publish/).locator("..");
}

/** It is the current day in new entries. */
async function clearDate(page: Page): Promise<void> {
	const segments = page.getByRole("group", { name: "Publication date" }).getByRole("spinbutton");
	await expect(segments).toHaveCount(3);

	for (const segment of await segments.all()) {
		await segment.click();

		for (let digit = 0; digit < 4; digit += 1) {
			await page.keyboard.press("Backspace");
		}
	}
}

async function saveNew(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page).not.toHaveURL(/\/new$/);
	await expect(page.getByText("Draft, not published yet")).toBeVisible();
}

for (const [name, baseURL] of [
	["react", undefined],
	["vue", nuxtUrl],
] as const) {
	test.describe(`with ${name}`, () => {
		if (baseURL != null) {
			test.use({ baseURL });
		}

		test("lists what is missing in a draft, and leads there", async ({ editor }) => {
			await editor.goto("/admin/collections/news/new");
			await getTitle(editor).fill("Incomplete");
			await clearDate(editor);
			await expect(getHint(editor)).toHaveCount(0);
			await saveNew(editor);

			const hint = getHint(editor);
			await expect(hint).toContainText("Before you can publish, or see a preview, complete:");
			await expect(hint.getByRole("listitem")).toHaveText(["Summary", "Publication date"]);
			await expect(editor.getByRole("link", { name: "Preview" })).toHaveCount(0);
			/** Not an error. */
			await expect(editor.getByRole("main").getByRole("alert")).toHaveCount(0);

			await hint.getByRole("button", { name: "Publication date" }).click();
			await expect(
				editor
					.getByRole("group", { name: "Publication date" })
					.locator("input, [role=spinbutton]")
					.first(),
			).toBeFocused();
			await hint.getByRole("button", { name: "Summary" }).click();
			await expect(editor.getByRole("textbox", { name: "Summary" })).toBeFocused();
			await editor.keyboard.type("Done.");
			await expect(hint.getByRole("listitem")).toHaveText(["Publication date"]);

			await editor.getByRole("button", { name: "Publish", exact: true }).click();
			const alert = editor.getByRole("main").getByRole("alert");
			await expect(alert).toHaveText("Please fix the highlighted fields.");
			await expect(hint).toHaveCount(0);
			await expect(alert.locator("..").getByRole("listitem")).toHaveText(["Publication date"]);

			/** Other tests count drafts. */
			await selectAction(editor, "Delete");
			await editor.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
			await expect(editor).toHaveURL(/\/collections\/news(\?|$)/);
		});

		test("expands the sections, and items, a field is in", async ({ editor }) => {
			await editor.goto("/admin/collections/pages/new");
			await getTitle(editor).fill(`Sections in ${name}`);

			for (let count = 0; count < 2; count++) {
				await editor.getByRole("button", { name: "Add section" }).click();
				await editor.getByRole("menuitem", { name: "Links" }).click();
			}

			await editor.getByRole("button", { name: "Add link" }).last().click();
			await editor.getByRole("textbox", { name: "Url" }).last().fill("/about");
			await saveNew(editor);

			await expect(editor.getByRole("textbox", { name: "Label" })).toHaveCount(0);
			await getHint(editor)
				.getByRole("button", { name: "Sections › Links 2 › Links › Link 1 › Label" })
				.click();
			await expect(editor.getByRole("textbox", { name: "Label" })).toBeFocused();
			await expect(editor.getByRole("textbox", { name: "Label" })).toBeInViewport();
		});
	});
}

test("switches to the language a field is in", async ({ editor, publishNews }) => {
	await openEntry(editor, await publishNews(createNews({ title: "Translated" })));
	await editor.getByRole("button", { name: /^Language: English/ }).click();
	await editor.getByRole("menuitemradio", { name: /Deutsch/ }).click();
	await editor.getByRole("button", { name: "Add translation" }).click();
	await getTitle(editor).fill("Übersetzt");
	await editor.getByRole("button", { name: "Save draft" }).click();
	await expect(editor.getByText(/^Incomplete draft saved at/)).toBeVisible();

	await editor.getByRole("button", { name: /^Language: Deutsch/ }).click();
	await editor
		.getByRole("menuitemradio", { name: /English/ })
		.first()
		.click();
	await expect(getTitle(editor)).toHaveValue("Translated");
	await getHint(editor).getByRole("button", { name: "Summary (Deutsch)" }).click();
	await expect(getTitle(editor)).toHaveValue("Übersetzt");
	await expect(editor.getByRole("textbox", { name: "Summary" })).toBeFocused();
});
