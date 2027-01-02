import { randomUUID } from "node:crypto";

import { createNews, expect, openEntry, test } from "./fixtures.ts";

/** A file of its own, since there is one library for all tests. */
function createImage() {
	const name = `map-${randomUUID().slice(0, 8)}`;

	return {
		name: `${name}.svg`,
		mimeType: "image/svg+xml",
		buffer: Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><title>${name}</title></svg>`,
		),
	};
}

test("files are not uploaded twice by mistake", async ({ editor, publishNews }) => {
	const image = createImage();
	const copy = { ...image, name: `copy-${image.name}` };
	const entry = await publishNews(createNews({ title: `Duplicate ${image.name}` }));

	await editor.goto("/admin/media");
	const input = editor.locator("input[type=file]");
	const file = editor.getByRole("main").getByRole("link", { name: image.name, exact: true });
	await editor.waitForLoadState("networkidle");
	await input.setInputFiles(image);
	/** The page reloads. */
	await expect(file).toBeVisible();
	await editor.waitForLoadState("networkidle");

	await input.setInputFiles(copy);
	const upload = editor.getByRole("main").locator("ul[aria-live]").getByRole("listitem");
	await expect(upload).toContainText(`already in the media library, as “${image.name}”.`);
	await expect(upload.getByRole("link", { name: "Show existing" })).toHaveAttribute(
		"href",
		/^\/admin\/media\/map-/,
	);
	await upload.getByRole("button", { name: "Upload anyway" }).click();
	await expect(editor.getByRole("main").getByRole("link", { name: copy.name })).toBeVisible();

	await openEntry(editor, entry);
	const field = editor.getByRole("group", { name: /^(Cover i|I)mage/ }).first();
	await field.getByRole("button", { name: "Choose" }).click();
	const picker = editor.getByRole("dialog");
	await picker.locator("input[type=file]").setInputFiles({ ...image, name: "again.svg" });
	await expect(picker.getByRole("button", { name: "Use existing" })).toBeVisible();
	await picker.getByRole("button", { name: "Use existing" }).click();
	await expect(picker).toBeHidden();
	await expect(field).toContainText(image.name);
});
