import { randomUUID } from "node:crypto";

import { nuxtUrl } from "../server/env.ts";
import { expect, openEntry, publish, saveDraft, selectAction, test } from "./fixtures.ts";
import { publishNuxtNews } from "./nuxt-news.ts";

/** The media library in vue. */
test.use({ baseURL: nuxtUrl });

/** A name of its own, since there is one library for all tests. */
function createImage() {
	const name = `photo-${randomUUID().slice(0, 8)}`;

	return {
		name,
		file: {
			name: `${name}.png`,
			mimeType: "image/png",
			/** With its name at the end, which decoders ignore, since the same file would be a duplicate. */
			buffer: Buffer.concat([
				Buffer.from(
					"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
					"base64",
				),
				Buffer.from(name),
			]),
		},
	};
}

test("files are uploaded, described, and deleted", async ({ editor }) => {
	const image = createImage();
	const other = createImage();
	const text = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Text.") };

	await editor.goto("/admin/media");
	const input = editor.locator("input[type=file]");
	await expect(input).toBeEnabled();
	await input.setInputFiles([image.file, text]);
	/** One is rejected. */
	const uploads = editor.getByRole("main").locator("ul[aria-live]").getByRole("listitem");
	await expect(uploads).toHaveCount(2);
	await expect(uploads.last()).toContainText("notes.txt: This file type is not supported.");
	await expect(uploads.first()).toHaveAttribute("data-status", "done");

	await input.setInputFiles(other.file);
	/** Added to the list, without loading the page again. */
	await expect(editor.getByRole("link", { name: other.name })).toBeVisible();
	await editor.getByRole("link", { name: image.name }).click();

	await expect(editor.getByRole("heading", { level: 1 })).toContainText(image.name);
	await expect(editor.getByText("Not used anywhere yet - it can be deleted.")).toBeVisible();
	await expect(editor.getByRole("link", { name: "Open original file" })).toHaveAttribute(
		"href",
		/^\/media\//,
	);
	const alt = editor.getByRole("textbox", { name: /^Alternative text/ });
	await alt.fill("A pixel.");
	await publish(editor);
	await editor.reload();
	await expect(alt).toHaveValue("A pixel.");

	await selectAction(editor, "Delete");
	await editor.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
	await expect(editor).toHaveURL("/admin/media");
	await expect(editor.getByRole("link", { name: other.name })).toBeVisible();
	await expect(editor.getByRole("link", { name: image.name })).toHaveCount(0);
});

test("files are not uploaded twice by mistake", async ({ editor, request }) => {
	const image = createImage();
	const copy = { ...image.file, name: `copy-${image.file.name}` };
	const entry = await publishNuxtNews(request, { title: `Duplicate ${image.name}` });

	await editor.goto("/admin/media");
	const input = editor.locator("input[type=file]");
	await expect(input).toBeEnabled();
	await input.setInputFiles(image.file);
	const upload = editor.getByRole("main").locator("ul[aria-live]").getByRole("listitem");
	await expect(upload).toHaveAttribute("data-status", "done");

	await input.setInputFiles(copy);
	await expect(upload).toContainText(`already in the media library, as “${image.file.name}”.`);
	await expect(upload.getByRole("link", { name: "Show existing" })).toHaveAttribute(
		"href",
		new RegExp(`^/admin/media/${image.name}-`),
	);
	await upload.getByRole("button", { name: "Upload anyway" }).click();
	await expect(upload).toHaveAttribute("data-status", "done");
	await expect(editor.getByRole("link", { name: copy.name })).toBeVisible();

	await openEntry(editor, entry);
	const field = editor.getByRole("group", { name: "Cover image (optional)" });
	await field.getByRole("button", { name: "Choose" }).click();
	const picker = editor.getByRole("dialog");
	await picker.locator("input[type=file]").setInputFiles({ ...copy, name: "again.png" });
	await expect(picker.getByRole("button", { name: "Use existing" })).toBeVisible();
	await picker.getByRole("button", { name: "Use existing" }).click();
	await expect(picker).toBeHidden();
	await expect(field).toContainText(image.name);
});

test("files which are used are not deleted", async ({ editor, request }) => {
	const image = createImage();
	const title = `Uses ${image.name}`;
	const entry = await publishNuxtNews(request, { title });

	await openEntry(editor, entry);
	await editor
		.getByRole("group", { name: "Cover image (optional)" })
		.getByRole("button", { name: "Choose" })
		.click();
	await editor.getByRole("dialog").locator("input[type=file]").setInputFiles(image.file);
	await expect(editor.getByRole("dialog")).toBeHidden();
	await saveDraft(editor);

	await editor.goto("/admin/media");
	await editor.getByRole("link", { name: image.name }).click();
	const usages = editor.getByRole("region", { name: "Used in" });
	await expect(usages.getByRole("link", { name: title })).toHaveAttribute("href", entry.adminUrl);
	await expect(usages).toContainText("Draft");

	await selectAction(editor, "Delete");
	const dialog = editor.getByRole("alertdialog");
	await expect(dialog.getByRole("link", { name: title })).toBeVisible();
	await dialog.getByRole("button", { name: "Delete" }).click();
	await expect(editor.getByRole("alert")).toContainText("This file is still used");
});
