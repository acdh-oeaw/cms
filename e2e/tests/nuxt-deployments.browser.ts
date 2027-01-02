import type { APIRequestContext } from "@playwright/test";

import { githubUrl, nuxtUrl } from "../server/env.ts";
import { expect, getTitle, publish, test } from "./fixtures.ts";
import { openNews } from "./nuxt-news.ts";

/** The editor in vue, with a site which is deployed by a workflow. */
test.use({ baseURL: nuxtUrl });

async function report(request: APIRequestContext, state: string): Promise<void> {
	await request.post(`${githubUrl}/test/deployment`, {
		data: { repository: "nuxt", type: "run", state },
	});
}

test("the editor shows whether what was published is on the site", async ({ editor, request }) => {
	await openNews(editor, request, { title: "Before" });
	await expect(editor.getByText("The site is being updated")).toHaveCount(0);

	await getTitle(editor).fill("After");
	await publish(editor);
	await expect(editor.getByText("The site is being updated")).toBeVisible();

	await report(request, "failure");
	await expect(editor.getByText("Updating the site failed")).toBeVisible();

	await getTitle(editor).fill("After again");
	await publish(editor);
	await expect(editor.getByText("The site is being updated")).toBeVisible();
	await report(request, "success");
	await expect(editor.getByText("The published changes are on the site.")).toBeVisible();
});
