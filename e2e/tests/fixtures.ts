import { randomUUID } from "node:crypto";

import { type Browser, type Page, test as base, expect } from "@playwright/test";

import { githubUrl, users } from "../server/env.ts";

type Marks = Array<{ type: string; attrs?: Record<string, unknown> }>;

export function paragraph(text: string, marks?: Marks) {
	return { type: "paragraph", content: [{ type: "text", text, marks }] };
}

export function createNews(params: {
	title: string;
	summary?: string;
	authors?: Array<string>;
	content?: Array<object>;
}) {
	const { title, summary = "A summary.", authors = [], content = [paragraph("Text.")] } = params;

	return {
		publicationDate: "2026-12-01",
		authors,
		translations: { "en-GB": { title, summary, content: { type: "doc", content } } },
	};
}

export interface NewsEntry {
	/** Where it is edited, and shown. */
	adminUrl: string;
	siteUrl: string;
}

interface Fixtures {
	/** Each signed in, in a browser of their own. */
	editor: Page;
	contributor: Page;
	/** Publishes versions of a new entry, one after another, so that tests do not depend on each other. */
	publishNews: (...versions: Array<ReturnType<typeof createNews>>) => Promise<NewsEntry>;
}

async function signIn(
	browser: Browser,
	login: string,
	use: (page: Page) => Promise<void>,
): Promise<void> {
	const context = await browser.newContext();
	const page = await context.newPage();
	const errors: Array<string> = [];

	page.on("pageerror", (error) => errors.push(error.message));

	await page.goto("/admin");
	await page.getByRole("link", { name: /sign in/i }).click();
	await page.getByRole("link", { name: login }).click();
	await expect(page).toHaveURL("/admin");

	await use(page);

	expect(errors, "errors in the browser").toEqual([]);
	await context.close();
}

export const test = base.extend<Fixtures>({
	editor: ({ browser }, use) => signIn(browser, users.editor, use),
	contributor: ({ browser }, use) => signIn(browser, users.contributor, use),
	publishNews: async ({ request }, use) => {
		await use(async (...versions) => {
			const id = `news-${randomUUID().slice(0, 8)}`;
			const response = await request.post(`${githubUrl}/test/push`, {
				data: { entry: `content/news/${id}`, versions },
			});

			expect(response.ok()).toBe(true);

			return { adminUrl: `/admin/collections/news/entries/${id}`, siteUrl: `/en/news/${id}` };
		});
	},
});

export async function openEntry(page: Page, entry: NewsEntry): Promise<void> {
	await page.goto(entry.adminUrl);
	await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
}

export function getTitle(page: Page) {
	return page.getByRole("textbox", { name: "Title" });
}

export async function saveDraft(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page.getByText(/^Draft saved at/)).toBeVisible();
}

export async function publish(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Publish", exact: true }).click();
	await expect(page.getByText(/^Published at/)).toBeVisible();
}

export async function selectAction(page: Page, name: string): Promise<void> {
	await page.getByRole("button", { name: "More actions" }).click();
	await page.getByRole("menuitem", { name }).click();
}

export { expect };
