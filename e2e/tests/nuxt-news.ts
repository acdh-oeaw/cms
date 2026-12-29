import { randomUUID } from "node:crypto";

import type { APIRequestContext, Page } from "@playwright/test";

import { githubUrl } from "../server/env.ts";
import { expect, openEntry, paragraph } from "./fixtures.ts";

interface News {
	title: string;
	authors?: Array<string>;
	content?: Array<object>;
}

/** Publishes versions of a new entry, one after another. News are not translated in this app. */
export async function publishNuxtNews(
	request: APIRequestContext,
	...versions: Array<News>
): Promise<{ adminUrl: string; siteUrl: string }> {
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

	return { adminUrl: `/admin/collections/news/entries/${id}`, siteUrl: `/news/${id}` };
}

export async function openNews(
	page: Page,
	request: APIRequestContext,
	...versions: Array<News>
): Promise<void> {
	await openEntry(page, await publishNuxtNews(request, ...versions));
}
