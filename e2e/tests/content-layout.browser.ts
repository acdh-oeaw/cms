import type { Locator, Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, test } from "./fixtures.ts";

async function getBox(locator: Locator): Promise<{ x: number; y: number; width: number }> {
	return (await locator.boundingBox())!;
}

function getFields(editor: Page): { content: Locator; summary: Locator; date: Locator } {
	return {
		content: editor.locator('[data-field$="content"] [contenteditable="true"]'),
		summary: editor.getByRole("textbox", { name: "Summary" }),
		date: editor.getByRole("group", { name: "Publication date" }).first(),
	};
}

for (const [name, baseURL] of [
	["react", undefined],
	["vue", nuxtUrl],
] as const) {
	test.describe(`with ${name}`, () => {
		if (baseURL != null) {
			test.use({ baseURL });
		}

		test("the content is in the main area, with other fields at the side, or below", async ({
			editor,
		}) => {
			await editor.setViewportSize({ width: 1440, height: 900 });
			await editor.goto("/admin/collections/news/new");
			const title = getTitle(editor);
			const { content, summary, date } = getFields(editor);
			await expect(content).toBeVisible();

			const wide = {
				title: await getBox(title),
				content: await getBox(content),
				summary: await getBox(summary),
				date: await getBox(date),
			};
			expect(wide.content.y).toBeGreaterThan(wide.title.y);
			expect(wide.content.width).toBeGreaterThan(wide.summary.width);
			expect(wide.summary.x).toBeGreaterThan(wide.content.x + wide.content.width);
			expect(wide.date.x).toBeGreaterThan(wide.content.x + wide.content.width);
			expect(wide.summary.y).toBeLessThan(wide.content.y);

			/** The buttons of an item are below its field, where they would leave it too little room. */
			await editor.setViewportSize({ width: 1280, height: 900 });
			await editor.getByRole("button", { name: "Add author" }).click();
			const author = await getBox(editor.getByRole("combobox", { name: "Author 1" }));
			const remove = await getBox(editor.getByRole("button", { name: "Remove Author 1" }));
			expect(author.width).toBeGreaterThan(120);
			expect(remove.y).toBeGreaterThan(author.y + 20);

			await editor.setViewportSize({ width: 800, height: 900 });
			await expect
				.poll(async () => (await getBox(summary)).y - (await getBox(content)).y)
				.toBeGreaterThan(0);
			expect((await getBox(date)).y).toBeGreaterThan((await getBox(content)).y);
		});
	});
}
