import { randomUUID } from "node:crypto";

import type { APIRequestContext, Page } from "@playwright/test";

import { githubUrl, nuxtUrl } from "../server/env.ts";
import { expect, getTitle, paragraph, publish, selectAction, test } from "./fixtures.ts";

/** Changes, earlier versions, and comments in the editor in vue. */
test.use({ baseURL: nuxtUrl });

/** Publishes versions of a new entry, one after another, and opens it. News are not translated in this app. */
async function openNews(
	page: Page,
	request: APIRequestContext,
	...versions: Array<{ title: string; authors?: Array<string>; content?: Array<object> }>
): Promise<void> {
	const id = `news-${randomUUID().slice(0, 8)}`;
	const response = await request.post(`${githubUrl}/test/push`, {
		data: {
			repository: "nuxt",
			entry: `content/news/${id}`,
			versions: versions.map(({ title, authors = [], content = [paragraph("Text.")] }) => {
				return {
					title,
					summary: "A summary.",
					publicationDate: "2026-12-01",
					authors,
					content: { type: "doc", content },
				};
			}),
		},
	});
	expect(response.ok()).toBe(true);

	await page.goto(`/admin/collections/news/entries/${id}`);
	await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
}

test("shows what changed since an entry was published in vue", async ({ editor, request }) => {
	const link = [{ type: "link", attrs: { href: "entry:pages/about" } }];
	const footnote = {
		type: "footnote",
		attrs: { text: { type: "doc", content: [paragraph("A note.")] } },
	};

	await openNews(editor, request, {
		title: "Hello world",
		content: [
			paragraph("A link", link),
			{ type: "paragraph", content: [{ type: "text", text: "Noted" }, footnote] },
			paragraph("End."),
		],
	});

	const button = editor.getByRole("button", { name: "Show changes" });
	await expect(button).toHaveCount(0);

	await getTitle(editor).fill("Hello wide world");
	const text = editor.getByRole("textbox", { name: "Content" }).first();
	await text.locator("p").first().click();
	await editor.keyboard.type("See: ");
	await text.locator("p", { hasText: "Noted" }).getByText("Noted").click();
	await editor.keyboard.type("!");
	await editor.getByRole("button", { name: "Add author" }).click();
	await editor.getByRole("combobox", { name: "Author 1" }).fill("jane");
	await editor.getByRole("option", { name: "Jane Doe" }).click();
	await button.click();

	const dialog = editor.getByRole("dialog", { name: "Changes" });
	await expect(dialog).toContainText("including unsaved changes");
	/** Without spaces, or labels, in between. */
	await expect(dialog.getByRole("listitem").filter({ hasText: "Title" }).locator("p")).toHaveText(
		"Hello wide world",
		{ useInnerText: true },
	);
	await expect(dialog.locator("ins", { hasText: "wide" })).toBeVisible();
	/** Links to entries have no url in the admin ui. */
	await expect(dialog.locator("del")).toContainText("A link (About)");
	await expect(dialog.locator("ins", { hasText: "See:" })).toContainText("(About)");
	await expect(dialog.locator("ins", { hasText: "Noted" })).toContainText("A note.");
	await expect(dialog.getByRole("link")).toHaveCount(0);
	await expect(dialog.getByText("1 unchanged paragraph or block")).toBeVisible();
	await expect(dialog.locator("ins", { hasText: "Jane Doe" })).toBeVisible();

	await editor.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);
	await expect(button).toBeFocused();
});

test("restores an earlier version in vue", async ({ editor, request }) => {
	await openNews(
		editor,
		request,
		{ title: "First", authors: ["jane-doe", "joe"] },
		{ title: "Second" },
	);
	await selectAction(editor, "History");

	const dialog = editor.getByRole("dialog");
	const versions = dialog.getByRole("listitem");
	await expect(versions).toHaveCount(2);
	await expect(versions.first()).toContainText("Published now");

	/** The button which was focused is gone. */
	const compare = versions.last().getByRole("button");
	await compare.click();
	await dialog.getByRole("button", { name: "Back" }).click();
	await expect(versions).toHaveCount(2);
	await editor.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);

	await selectAction(editor, "History");
	await compare.click();
	await expect(dialog.getByText(/do not exist anymore: People “joe”/)).toBeVisible();
	await dialog.getByRole("button", { name: "Restore in editor" }).click();

	await expect(dialog).toHaveCount(0);
	await expect(getTitle(editor)).toHaveValue("First");
	await expect(editor.getByText("Unsaved changes")).toBeVisible();
	await expect(editor.getByText(/Missing entry “joe”/)).toBeVisible();

	await publish(editor);
	await selectAction(editor, "History");
	await expect(versions).toHaveCount(3);
});

test("comments are added, resolved, and deleted in vue", async ({ editor, request }) => {
	await openNews(editor, request, { title: "Title" });

	const button = editor.getByRole("button", { name: "Comments" });
	await button.click();
	const dialog = editor.getByRole("dialog", { name: "Comments" });
	await expect(dialog.getByText("No open comments.")).toBeVisible();
	const text = dialog.getByRole("textbox", { name: "New comment" });
	const add = dialog.getByRole("button", { name: "Add comment" });

	await dialog.getByRole("combobox", { name: "About" }).click();
	await editor.getByRole("option", { name: "Title", exact: true }).click();
	await text.fill("Is this right?\nI am not sure.");
	await add.click();
	const comments = dialog.getByRole("list", { name: "Open comments" }).getByRole("listitem");
	await expect(comments).toContainText("I am not sure.");
	await expect(comments).toContainText("Title");
	await expect(text).toHaveValue("");
	await expect(text).toBeFocused();
	await text.fill("Another.");
	await add.click();
	await expect(comments).toHaveCount(2);

	await comments.first().getByRole("button", { name: "Resolve" }).click();
	await expect(comments).toHaveCount(1);
	/** The button which was focused is gone. */
	await editor.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);
	/** Comments are not part of the entry. */
	await expect(editor.getByText("Unsaved changes")).toHaveCount(0);

	await editor.reload();
	await editor.getByRole("button", { name: "Comments 1 open" }).click();
	await dialog.getByRole("button", { name: "Show resolved (1)" }).click();
	const resolved = dialog.getByRole("list", { name: "Resolved comments" });
	await expect(resolved).toContainText("Resolved by ed");
	await resolved.getByRole("button", { name: "Reopen" }).click();
	await expect(comments).toHaveCount(2);

	await comments.last().getByRole("button", { name: "Delete" }).click();
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await dialog.getByRole("button", { name: "Delete", exact: true }).last().click();
	await expect(comments).toHaveCount(1);
});
