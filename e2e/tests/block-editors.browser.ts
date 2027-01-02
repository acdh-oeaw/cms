import { randomUUID } from "node:crypto";

import type { Locator, Page } from "@playwright/test";

import { createNews, expect, openEntry, test } from "./fixtures.ts";

/** A file of its own for each test, since the same file is only uploaded once. */
function createImage() {
	return {
		name: "map.svg",
		mimeType: "image/svg+xml",
		buffer: Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><title>${randomUUID()}</title><rect width="400" height="200" fill="silver"/></svg>`,
		),
	};
}

async function insertHotspots(page: Page): Promise<Locator> {
	const text = page.getByRole("textbox", { name: "Content" });

	await text.click();
	await page
		.getByRole("toolbar", { name: "Content formatting" })
		.getByRole("button", { name: "Insert", exact: true })
		.click();
	await page.getByRole("menuitem", { name: "Image with hotspots" }).click();

	return text;
}

test("custom blocks are edited with a component of the app", async ({ editor, publishNews }) => {
	await openEntry(editor, await publishNews(createNews({ title: "Hotspots" })));
	const text = await insertHotspots(editor);
	const x = text.getByRole("textbox", { name: "Position from the left (%)" });
	const y = text.getByRole("textbox", { name: "Position from the top (%)" });

	/** A file which was just uploaded is available right away. */
	await text.getByRole("button", { name: "Choose" }).click();
	await editor.getByRole("dialog").locator("input[type=file]").setInputFiles(createImage());
	const picture = text.locator('img[src^="/media/"][width="400"]');
	await expect(picture).toBeVisible();
	const box = (await picture.boundingBox())!;

	await picture.click({ position: { x: box.width / 4, y: box.height / 2 } });
	const hotspot = text.getByRole("button", { name: /^Hotspot 1:/ });
	await expect(hotspot).toHaveAttribute("aria-pressed", "true");
	await expect(x).toHaveValue("25");
	await expect(y).toHaveValue("50");
	await text.getByRole("textbox", { name: "Label" }).fill("Vienna");
	await expect(text.getByRole("button", { name: "Hotspot 1: Vienna" })).toBeVisible();

	/** Changes which quickly follow each other are undone together, see `newGroupDelay` of prosemirror. */
	await editor.waitForTimeout(1000);

	/** Dragging changes both fields, in one step. */
	const start = (await hotspot.boundingBox())!;
	const target = (await picture.boundingBox())!;
	await editor.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
	await editor.mouse.down();
	await editor.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 5 });
	await editor.mouse.move(target.x + target.width * 0.75, target.y + target.height * 0.25, {
		steps: 5,
	});
	await editor.mouse.up();
	await expect(x).toHaveValue("75");
	await expect(y).toHaveValue("25");

	const undo = editor
		.getByRole("toolbar", { name: "Content formatting" })
		.getByRole("button", { name: "Undo" });
	await undo.click();
	await expect(x).toHaveValue("25");
	await expect(y).toHaveValue("50");
	await expect(text.getByRole("textbox", { name: "Label" })).toHaveValue("Vienna");

	await hotspot.focus();
	await editor.keyboard.press("ArrowRight");
	await editor.keyboard.press("ArrowRight");
	await editor.keyboard.press("ArrowDown");
	await expect(x).toHaveValue("27");
	await expect(y).toHaveValue("51");

	await text.getByRole("button", { name: "Add hotspot" }).click();
	await expect(text.getByRole("button", { name: /^Hotspot 2:/ })).toBeVisible();
	await text.getByRole("button", { name: "Remove hotspot 2" }).click();
	await expect(text.getByRole("button", { name: /^Hotspot 2:/ })).toHaveCount(0);

	/** The preview is shown instead of the form. */
	await text.getByRole("button", { name: "Image with hotspots", exact: true }).click();
	await expect(x).toBeHidden();
	await expect(text.getByRole("img", { name: "map.svg" })).toBeVisible();
});

test("sections are edited with the same component", async ({ editor }) => {
	await editor.goto("/admin/collections/pages/new");
	await editor.getByRole("button", { name: "Add section" }).click();
	await editor.getByRole("menuitem", { name: "Image with hotspots" }).click();
	const sections = editor.getByRole("group", { name: "Sections" });

	await sections.getByRole("button", { name: "Choose" }).click();
	await editor.getByRole("dialog").locator("input[type=file]").setInputFiles(createImage());
	await expect(sections.locator('img[src^="/media/"][width="400"]')).toBeVisible();
	await sections.getByRole("button", { name: "Add hotspot" }).click();
	await expect(sections.getByRole("textbox", { name: "Position from the left (%)" })).toHaveValue(
		"50",
	);

	/** Issues are shown at the hotspot, and its field. */
	await editor.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(sections.getByRole("button", { name: /^Hotspot 1:/ })).toHaveAttribute(
		"data-invalid",
		"true",
	);
	await expect(sections.getByRole("textbox", { name: "Label" })).toHaveAttribute(
		"aria-invalid",
		"true",
	);
	await sections.getByRole("textbox", { name: "Label" }).fill("Vienna");
	await expect(sections.getByRole("button", { name: "Hotspot 1: Vienna" })).toHaveAttribute(
		"data-invalid",
		"false",
	);
});
