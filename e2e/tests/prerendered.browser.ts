import { randomUUID } from "node:crypto";

import { prerenderedDeployUrl, prerenderedUrl } from "../server/env.ts";
import { expect, getTitle, publish, saveDraft, test } from "./fixtures.ts";

test.use({ baseURL: prerenderedUrl });

/** A png of 64 by 48 pixels, in a single color. */
const image = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAfUlEQVRoge2SwQ0AQRCC7IBOfV79VwaZrAkFgDF8PU10AxZQfUV2od4lugELqL4iu1DvEt2ABVRfkV2od4luwAKqr8gu1LtEN2AB1VdkF+pdohuwgOorsgv1LtENWED1FdmFepfoBiyg+orsQr1LdAMWUH1FdqHeJboBjwf8JB9kppstfGUAAAAASUVORK5CYII=",
	"base64",
);

test("prerendered pages have previews, and are built again after publishing", async ({
	editor,
	request,
}) => {
	const url = "/news/hello-world";
	/** Another one for each attempt, since the site keeps what was published before. */
	const word = randomUUID().slice(0, 8);
	const title = `Hello ${word}`;

	await editor.goto("/admin/collections/news/entries/hello-world");
	await getTitle(editor).fill(title);
	const cover = editor.getByRole("group", { name: "Cover image" });
	await cover.getByRole("button", { name: /^(Choose|Change)$/ }).click();
	await editor.locator('input[type="file"]').setInputFiles({
		name: "green.png",
		mimeType: "image/png",
		buffer: image,
	});
	await expect(cover).toContainText("green");
	await saveDraft(editor);

	const opened = editor.waitForEvent("popup");
	await editor.getByRole("link", { name: "Preview" }).click();
	const preview = await opened;
	await expect(preview).toHaveURL(`/preview${url}?preview`);
	await expect(preview.getByRole("heading", { name: title })).toBeVisible();

	await preview.getByRole("link", { name: "Exit preview" }).click();
	await expect(preview).toHaveURL(url);
	await expect(preview.getByRole("heading", { level: 1 })).toBeVisible();
	await expect(preview.getByRole("heading", { name: title })).toHaveCount(0);

	await publish(editor);

	/** The editor says when the site shows it. */
	await expect(editor.getByText("The site is being updated")).toBeVisible();
	await editor.reload();
	await expect(editor.getByText("The site is being updated")).toBeVisible();
	await expect(editor.getByText("The published changes are on the site.")).toBeVisible({
		timeout: 60_000,
	});
	expect(await (await request.get(url)).text()).toContain(title);

	await expect.poll(async () => (await request.get(prerenderedDeployUrl)).status()).toBe(200);
	await preview.goto(url);
	const published = preview.getByRole("article").locator("img");
	await expect
		.poll(() => published.evaluate((element: HTMLImageElement) => element.naturalWidth))
		.toBeGreaterThan(0);

	/** The search index is a part of the build. */
	await preview.goto(`/search?q=${word}`);
	await preview.getByRole("link", { name: title }).click();
	await expect(preview).toHaveURL(new RegExp(`${url}/?$`));
});

test("previews need a session", async ({ page }) => {
	await page.goto("/preview/news/built-ahead");
	await expect(page).toHaveURL("/admin/login?returnTo=%2Fpreview%2Fnews%2Fbuilt-ahead");
});
