import type { Locator, Page } from "@playwright/test";

import { nuxtUrl } from "../server/env.ts";
import { expect, publish, saveDraft, test } from "./fixtures.ts";
import { createEvent } from "./nuxt-events.ts";

/** Lists, and sections in the editor in vue. */
test.use({ baseURL: nuxtUrl });

function getProgramme(page: Page): Locator {
	return page.getByRole("group", { name: "Programme" });
}

/** The headers of all talks, in order, with what is shown of their content while they are collapsed. */
function getTalks(page: Page): Locator {
	return getProgramme(page).getByRole("button", { name: /^Talk \d/ });
}

async function addTalk(page: Page, title: string): Promise<void> {
	await page.getByRole("button", { name: "Add section" }).click();
	await page.getByRole("menuitem", { name: "Talk" }).click();
	await getProgramme(page).getByRole("textbox", { name: "Title" }).last().fill(title);
}

async function addTalks(page: Page): Promise<void> {
	await addTalk(page, "One");
	await addTalk(page, "Two");
	await addTalk(page, "Three");
	/** New sections are expanded. */
	await expect(getTalks(page)).toHaveText(["Talk 1", "Talk 2", "Talk 3"]);
	await page.getByRole("button", { name: "Collapse all" }).click();
	await expect(getTalks(page)).toHaveText(["Talk 1One", "Talk 2Two", "Talk 3Three"]);
}

test("sections are moved, duplicated, and removed", async ({ editor }) => {
	await createEvent(editor, "Sections");
	const talks = getTalks(editor);
	await addTalks(editor);

	const up = editor.getByRole("button", { name: "Move Talk 2 up" });
	await up.click();
	await expect(talks).toHaveText(["Talk 1Two", "Talk 2One", "Talk 3Three"]);
	await expect(editor.getByText("Talk 2 moved to position 1 of 3.")).toBeAttached();
	/** It cannot move up any further, but keeps the focus. */
	const first = editor.getByRole("button", { name: "Move Talk 1 up" });
	await expect(first).toBeFocused();
	await expect(first).toHaveAttribute("aria-disabled", "true");
	await editor.keyboard.press("Enter");
	await expect(talks).toHaveText(["Talk 1Two", "Talk 2One", "Talk 3Three"]);

	/** With the keyboard. */
	await editor.getByRole("button", { name: "Drag Talk 1" }).focus();
	await editor.keyboard.press("Enter");
	await editor.keyboard.press("End");
	await editor.keyboard.press("Enter");
	await expect(talks).toHaveText(["Talk 1One", "Talk 2Three", "Talk 3Two"]);
	await expect(editor.getByText("Talk 1 moved to position 3 of 3.")).toBeAttached();
	await expect(editor.getByRole("button", { name: "Drag Talk 3" })).toBeFocused();
	await editor.keyboard.press("Enter");
	await editor.keyboard.press("ArrowUp");
	await editor.keyboard.press("Escape");
	await expect(talks).toHaveText(["Talk 1One", "Talk 2Three", "Talk 3Two"]);

	/** With the pointer. */
	const handle = editor.getByRole("button", { name: "Drag Talk 3" });
	const target = (await talks.first().boundingBox())!;
	await handle.hover();
	await editor.mouse.down();
	await editor.mouse.move(target.x, target.y + 20, { steps: 8 });
	await editor.mouse.move(target.x, target.y - 10, { steps: 4 });
	await editor.mouse.up();
	await expect(talks).toHaveText(["Talk 1Two", "Talk 2One", "Talk 3Three"]);

	/** The copy is new, so it is expanded, and the others stay as they are. */
	await editor.getByRole("button", { name: "Duplicate Talk 1" }).click();
	await expect(talks).toHaveText(["Talk 1Two", "Talk 2", "Talk 3One", "Talk 4Three"]);
	const title = getProgramme(editor)
		.getByRole("textbox", { name: "Title" })
		.filter({ visible: true });
	await expect(title).toHaveValue("Two");
	await title.fill("Copy");
	await editor.getByRole("button", { name: "Remove Talk 1" }).click();
	await expect(talks).toHaveText(["Talk 1", "Talk 2One", "Talk 3Three"]);
	await expect(title).toHaveValue("Copy");

	await publish(editor);
	await editor.goto("/events");
	await expect(
		editor.getByRole("listitem").filter({ hasText: "Sections (2040-02-03)" }).getByRole("listitem"),
	).toHaveText(["Copy", "One", "Three"]);
});

test("short items are always shown, and keep what was entered when moved", async ({ editor }) => {
	await createEvent(editor, "Links");
	const links = editor.getByRole("group", { name: "Links (optional)", exact: true });
	const labels = links.getByRole("textbox", { name: "Label" });

	for (const label of ["One", "Two"]) {
		await links.getByRole("button", { name: "Add link" }).click();
		await labels.last().fill(label);
		await links.getByRole("textbox", { name: "Url" }).last().fill("/about");
	}

	await expect(editor.getByRole("button", { name: "Collapse all" })).toHaveCount(0);
	await links.getByRole("button", { name: "Move Link 1 down" }).click();
	await expect(labels.first()).toHaveValue("Two");
	await expect(labels.last()).toHaveValue("One");

	/** A list in a section, in which all items are fields without a label of their own. */
	await addTalk(editor, "Opening");
	const programme = getProgramme(editor);
	await programme.getByRole("button", { name: "Add speaker" }).click();
	await programme.getByRole("combobox", { name: "Speaker 1" }).fill("jane");
	await editor.getByRole("option", { name: "Jane Doe" }).click();
	await saveDraft(editor);

	await editor.reload();
	await expect(labels.first()).toHaveValue("Two");
	await expect(labels.last()).toHaveValue("One");
	/** The only section is not collapsed. */
	await expect(programme.getByRole("combobox", { name: "Speaker 1" })).toHaveValue("Jane Doe");
});

test("errors in collapsed sections are pointed out", async ({ editor }) => {
	await createEvent(editor, "Errors");
	await addTalks(editor);
	await getTalks(editor).nth(1).click();
	await getProgramme(editor)
		.getByRole("textbox", { name: "Title" })
		.filter({ visible: true })
		.fill("");
	await getTalks(editor).nth(1).click();
	await editor.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(getProgramme(editor).getByText("Has errors")).toHaveCount(1);
	await getTalks(editor).nth(1).click();
	await expect(getProgramme(editor).getByText("Has errors")).toHaveCount(0);
	await expect(
		getProgramme(editor).getByRole("textbox", { name: "Title" }).filter({ visible: true }),
	).toHaveAttribute("aria-invalid", "true");
	/** Rather than the message of valibot. */
	await expect(getProgramme(editor).getByText("Invalid length")).toHaveCount(0);
	await expect(getProgramme(editor).getByText("Required.")).toBeVisible();
});

test("sections are translated along with the entry", async ({ editor }) => {
	await createEvent(editor, "Translated sections");
	await addTalk(editor, "Opening");
	const title = getProgramme(editor).getByRole("textbox", { name: "Title" });
	const menu = editor.getByRole("button", { name: /^Language:/ });

	await menu.click();
	await editor.getByRole("menuitemradio", { name: /Deutsch/ }).click();
	await expect(
		getProgramme(editor).getByText("This entry is not translated to Deutsch yet."),
	).toBeVisible();
	await editor.getByRole("button", { name: "Copy from English" }).click();
	await expect(title).toHaveValue("Opening");
	await expect(title).toHaveAttribute("lang", "de");
	await title.fill("Eröffnung");

	await menu.click();
	await editor.getByRole("menuitemradio", { name: /English/ }).click();
	await expect(title).toHaveValue("Opening");
	await saveDraft(editor);
});
