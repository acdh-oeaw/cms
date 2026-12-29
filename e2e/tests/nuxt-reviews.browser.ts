import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, openEntry, publish, saveDraft, selectAction, test } from "./fixtures.ts";
import { openNews, publishNuxtNews } from "./nuxt-news.ts";

/** Reviews in the editor in vue. */
test.use({ baseURL: nuxtUrl });

test("a draft is sent back, changed, and approved in vue", async ({
	contributor,
	editor,
	request,
}) => {
	const entry = await publishNuxtNews(request, { title: "Before" });

	await openEntry(contributor, entry);
	await expect(contributor.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
	await getTitle(contributor).fill("Too long a title");
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText(/^Review requested at/)).toBeVisible();
	await expect(contributor.getByRole("button", { name: "Request review" })).toHaveCount(0);

	await openEntry(editor, entry);
	await expect(editor.getByText("Ready for review")).toBeVisible();
	await selectAction(editor, "Request changes");
	const dialog = editor.getByRole("dialog");
	const text = dialog.getByRole("textbox", { name: "What should be changed?" });
	await expect(text).toBeFocused();
	await expect(dialog.getByRole("button", { name: "Request changes" })).toBeDisabled();
	await text.fill("A shorter title, please.\nAnd a summary.");
	await dialog.getByRole("button", { name: "Request changes" }).click();
	await expect(editor.getByText(/^Changes requested at/)).toBeVisible();
	await expect(dialog).toHaveCount(0);

	await openEntry(contributor, entry);
	const note = contributor.getByText("A shorter title, please.");
	await expect(note).toBeVisible();
	await expect(contributor.getByText(/^Changes requested by ed/)).toBeVisible();
	await getTitle(contributor).fill("Short");
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText(/^Review requested at/)).toBeVisible();
	await expect(note).toHaveCount(0);

	await openEntry(editor, entry);
	await selectAction(editor, "Approve");
	await expect(editor.getByText("Approved", { exact: true })).toBeVisible();

	/** The approval is only for what was reviewed. */
	await getTitle(editor).fill("Shorter");
	await saveDraft(editor);
	await expect(editor.getByText("Ready for review")).toBeVisible();
	await publish(editor);
	await expect(editor.getByText("Ready for review")).toHaveCount(0);
});

test("a review request is withdrawn in vue", async ({ contributor, request }) => {
	await openNews(contributor, request, { title: "Title" });
	await getTitle(contributor).fill("Another title");
	await contributor.getByRole("button", { name: "Request review" }).click();
	await expect(contributor.getByText("Ready for review")).toBeVisible();

	await selectAction(contributor, "Withdraw review request");
	await expect(contributor.getByText("Review request withdrawn")).toBeVisible();
	await expect(contributor.getByText("Ready for review")).toHaveCount(0);
	await expect(contributor.getByRole("button", { name: "Request review" })).toBeVisible();
	/** The draft stays. */
	await expect(getTitle(contributor)).toHaveValue("Another title");
	await expect(contributor.getByText("Unpublished changes")).toBeVisible();
});
