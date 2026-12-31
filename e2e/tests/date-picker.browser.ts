import { expect, test } from "./fixtures.ts";

test("the calendar does not scroll horizontally", async ({ editor }) => {
	await editor.goto("/admin/collections/news/new");
	const date = editor.getByRole("group", { name: /Publication date/ }).first();
	await date.getByRole("button").click();

	const calendar = editor.locator('[data-slot="popover-inner"]');
	await expect(calendar.getByRole("grid")).toBeVisible();
	const overflow = await calendar.evaluate((element) => element.scrollWidth - element.clientWidth);
	expect(overflow).toBe(0);
});
