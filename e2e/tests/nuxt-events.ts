import type { Page } from "@playwright/test";

import { expect, getTitle } from "./fixtures.ts";

export function getDate(page: Page, label: string): { fill: (value: string) => Promise<void> } {
	const group = page.getByRole("group", { name: label, exact: true });

	return {
		/** All segments, one after another. */
		async fill(value) {
			await group.getByRole("spinbutton").first().click();
			await page.keyboard.type(value);
		},
	};
}

/** Saved as a draft, so that it has a url of its own. */
export async function createEvent(page: Page, title: string): Promise<void> {
	await page.goto("/admin/collections/events/new");
	await getTitle(page).fill(title);
	await getDate(page, "Date").fill("03022040");
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page).not.toHaveURL(/\/new/);
	await expect(page.getByText("Draft, not published yet")).toBeVisible();
}
