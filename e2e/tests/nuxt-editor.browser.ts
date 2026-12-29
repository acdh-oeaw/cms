import type { Locator, Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, publish, saveDraft, selectAction, test } from "./fixtures.ts";

/** The editor in vue, which is used for entries with simple fields only. */
test.use({ baseURL: nuxtUrl });

function getDate(page: Page, label: string): { fill: (value: string) => Promise<void> } {
	const group = page.getByRole("group", { name: label, exact: true });

	return {
		/** All segments, one after another. */
		async fill(value) {
			await group.getByRole("spinbutton").first().click();
			await page.keyboard.type(value);
		},
	};
}

function getAlert(page: Page): Locator {
	return page.getByRole("main").getByRole("alert");
}

async function createEvent(page: Page, title: string): Promise<void> {
	await page.goto("/admin/collections/events/new");
	await getTitle(page).fill(title);
	await getDate(page, "Date").fill("03022040");
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page).not.toHaveURL(/\/new/);
	await expect(page.getByText("Draft, not published yet")).toBeVisible();
}

test("all simple fields are saved, and validated", async ({ editor }) => {
	await createEvent(editor, "All fields");
	await editor.reload();
	await expect(getTitle(editor)).toHaveValue("All fields");

	await editor.getByRole("combobox", { name: /^Format/ }).click();
	await editor.getByRole("option", { name: "Online" }).click();
	await editor.getByRole("checkbox", { name: "Researchers" }).click();
	await editor.getByRole("checkbox", { name: "Cancelled" }).click();
	const host = editor.getByRole("combobox", { name: /^Host/ });
	await host.fill("jane");
	await editor.getByRole("option", { name: "Jane Doe" }).click();
	await getDate(editor, "Deadline (optional)").fill("010220401030");

	/** Not rounded, but not valid. */
	const seats = editor.getByRole("spinbutton", { name: /^Seats/ });
	await seats.fill("1.5");
	const url = editor.getByRole("textbox", { name: /^Url/ });
	await url.fill("example");
	await expect(editor.getByText("Must be a whole number.")).toHaveCount(0);
	await editor.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(getAlert(editor)).toHaveText("Please fix the highlighted fields.");
	await expect(editor.getByText("Must be a whole number.")).toBeVisible();
	await expect(url).toHaveAttribute("aria-invalid", "true");

	await seats.fill("15");
	await url.fill("https://example.org");
	await expect(url).not.toHaveAttribute("aria-invalid", "true");
	/** With the keyboard. */
	await editor.keyboard.press("ControlOrMeta+s");
	await expect(editor.getByText(/^Draft saved at/)).toBeVisible();

	await editor.reload();
	await expect(editor.getByRole("combobox", { name: /^Format/ })).toContainText("Online");
	await expect(editor.getByRole("checkbox", { name: "Researchers" })).toBeChecked();
	await expect(editor.getByRole("checkbox", { name: "General public" })).not.toBeChecked();
	await expect(editor.getByRole("checkbox", { name: "Cancelled" })).toBeChecked();
	await expect(host).toHaveValue("Jane Doe");
	await expect(seats).toHaveValue("15");
	await expect(
		editor.getByRole("group", { name: "Deadline (optional)" }).getByRole("spinbutton").nth(3),
	).toHaveValue("10");

	/** Optional fields can be cleared. */
	await editor.getByRole("button", { name: "Clear Host" }).click();
	await editor.getByRole("combobox", { name: /^Format/ }).click();
	await editor.getByRole("option", { name: "None" }).click();
	await publish(editor);

	await editor.goto("/events");
	await expect(editor.getByText("All fields (2040-02-03, cancelled)")).toBeVisible();
});

test("dates are picked in the calendar, or emptied", async ({ editor }) => {
	await createEvent(editor, "Dates");
	const day = editor
		.getByRole("group", { name: "Date", exact: true })
		.getByRole("spinbutton")
		.first();

	await editor.getByRole("button", { name: "Calendar Date" }).click();
	await editor.getByRole("dialog").getByText("17", { exact: true }).click();
	await expect(day).toHaveValue("17");
	await saveDraft(editor);

	await day.click();
	await editor.keyboard.press("Backspace");
	await editor.keyboard.press("Backspace");
	await editor.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(getAlert(editor)).toHaveText("Please fix the highlighted fields.");
	/** The other parts of the date are still there. */
	await day.click();
	await editor.keyboard.type("09");
	await publish(editor);
	await editor.goto("/events");
	await expect(editor.getByText("Dates (2040-02-09)")).toBeVisible();
});

test("an entry is translated", async ({ editor }) => {
	await createEvent(editor, "Languages");
	const menu = editor.getByRole("button", { name: /^Language:/ });

	await expect(menu).toHaveAccessibleName("Language: English, translated to 1 of 2 languages");
	await menu.click();
	await editor.getByRole("menuitemradio", { name: /Deutsch/ }).click();
	await expect(editor.getByText("This entry is not translated to Deutsch yet.")).toBeVisible();
	await editor.getByRole("button", { name: "Copy from English" }).click();
	await expect(getTitle(editor)).toHaveValue("Languages");
	await expect(getTitle(editor)).toHaveAttribute("lang", "de");
	await getTitle(editor).fill("Sprachen");
	await saveDraft(editor);

	await menu.click();
	await editor.getByRole("menuitemradio", { name: /English/ }).click();
	await expect(getTitle(editor)).toHaveValue("Languages");

	await selectAction(editor, "Publish only English");
	const dialog = editor.getByRole("alertdialog");
	await expect(dialog).toContainText("Changes to other languages stay in the draft.");
	await dialog.getByRole("button", { name: "Publish English" }).click();
	await expect(editor.getByText(/^English published at/)).toBeVisible();
	await expect(editor.getByText("Unpublished changes")).toBeVisible();

	await menu.click();
	await editor.getByRole("menuitem", { name: "Remove English translation" }).click();
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(getTitle(editor)).toHaveValue("Languages");
});

test("drafts are discarded, and entries deleted, after a confirmation", async ({ editor }) => {
	await createEvent(editor, "Removed");
	await publish(editor);
	const url = editor.url();

	await getTitle(editor).fill("Changed");
	await saveDraft(editor);
	await selectAction(editor, "Discard draft");
	const dialog = editor.getByRole("alertdialog");
	await expect(dialog).toContainText("The published version stays as it is.");
	await dialog.getByRole("button", { name: "Discard draft" }).click();
	await expect(getTitle(editor)).toHaveValue("Removed");

	/** Leaving the page would lose changes. */
	await getTitle(editor).fill("Unsaved");
	await expect(editor.getByText("Unsaved changes")).toBeVisible();
	let isWarned = false;
	editor.once("dialog", (warning) => {
		isWarned = warning.type() === "beforeunload";
		void warning.accept();
	});
	await editor.goto("/admin");
	expect(isWarned).toBe(true);

	await editor.goto(url);
	await selectAction(editor, "Delete");
	await expect(dialog).toContainText("No other entries use it.");
	await dialog.getByRole("button", { name: "Delete" }).click();
	await expect(editor).toHaveURL("/admin/collections/events");
	await expect(editor.getByRole("main").getByText("Removed")).toHaveCount(0);
});

test("contributors get the editor in react, to request reviews", async ({ contributor }) => {
	await contributor.goto("/admin/collections/events/entries/anniversary");
	await expect(contributor.getByRole("button", { name: "Request review" })).toBeVisible();
});
