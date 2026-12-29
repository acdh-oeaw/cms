import type { Locator, Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, publish, saveDraft, selectAction, test } from "./fixtures.ts";
import { createEvent, getDate } from "./nuxt-events.ts";

/** The editor in vue, with simple fields. */
test.use({ baseURL: nuxtUrl });

function getAlert(page: Page): Locator {
	return page.getByRole("main").getByRole("alert");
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

test("fields are compared with, and copied from another language", async ({ editor }) => {
	await createEvent(editor, "Compared");
	const description = editor.getByRole("textbox", { name: /^Description/ });
	await description.click();
	await editor.keyboard.type("A long day.");
	await saveDraft(editor);

	const menu = editor.getByRole("button", { name: /^Language:/ });
	await menu.click();
	await editor.getByRole("menuitemradio", { name: /Deutsch/ }).click();
	await editor.getByRole("button", { name: "Add translation" }).click();
	await expect(getTitle(editor)).toHaveValue("");

	/** Next to each other. */
	const originals = editor.getByRole("group", { name: / in English$/ });
	await expect(originals).toHaveCount(0);
	await menu.click();
	await editor.getByRole("menuitemcheckbox", { name: "English" }).click();
	await expect(originals).toHaveCount(2);
	await expect(originals.first()).toContainText("Compared");
	await expect(originals.last()).toContainText("A long day.");

	/** Without a question, since nothing is lost. */
	const copyDescription = editor.getByRole("button", {
		name: "Description in Deutsch: copy from another language",
	});
	await copyDescription.click();
	await editor.getByRole("menuitem", { name: "Copy from English" }).click();
	await expect(description).toHaveText("A long day.");
	await description.click();
	await editor.keyboard.press("ControlOrMeta+a");
	await editor.keyboard.type("Ein langer Tag.");

	await copyDescription.click();
	await editor.getByRole("menuitem", { name: "Copy from English" }).click();
	const dialog = editor.getByRole("alertdialog");
	await expect(dialog).toContainText("Replace “Description” in Deutsch?");
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(description).toHaveText("Ein langer Tag.");
	await copyDescription.click();
	await editor.getByRole("menuitem", { name: "Copy from English" }).click();
	await dialog.getByRole("button", { name: "Replace" }).click();
	await expect(description).toHaveText("A long day.");
	/** Confirming does not submit the form. */
	await expect(editor.getByText("Unsaved changes")).toBeVisible();

	await getTitle(editor).fill("Sprachen");
	await saveDraft(editor);
	await editor.reload();
	/** Remembered for the next entries. */
	await menu.click();
	await editor.getByRole("menuitemradio", { name: /Deutsch/ }).click();
	await expect(description).toHaveText("A long day.");
	await expect(originals).toHaveCount(2);
	await menu.click();
	await editor.getByRole("menuitemcheckbox", { name: "English" }).click();
	await expect(originals).toHaveCount(0);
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
