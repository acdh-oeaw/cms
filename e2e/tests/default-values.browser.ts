import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, test } from "./fixtures.ts";

/** Where it is another day than in utc, which is what a default from the server would be. */
const timezoneId = new Date().getUTCHours() >= 11 ? "Pacific/Kiritimati" : "Pacific/Pago_Pago";
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: timezoneId }).format(new Date());

for (const [name, baseURL] of [
	["react", undefined],
	["vue", nuxtUrl],
] as const) {
	test(`a new entry is dated today, where the editor is, with ${name}`, async ({ browser }) => {
		const context = await browser.newContext({ timezoneId, ...(baseURL != null && { baseURL }) });
		const page = await context.newPage();

		await page.goto("/admin");
		await page.getByRole("link", { name: /sign in/i }).click();
		await page.getByRole("link", { name: "ed", exact: true }).click();
		await expect(page).toHaveURL(/\/admin$/);
		await page.goto("/admin/collections/news/new");
		await getTitle(page).fill(`Dated ${String(Date.now())}`);

		/** Not saved, since other tests count drafts. */
		await page.route("**/api/cms/**", (route) =>
			route.request().method() === "GET" ? route.continue() : route.abort(),
		);
		const request = page.waitForRequest(
			(request) => request.method() !== "GET" && request.url().includes("/api/cms/"),
		);
		await page.getByRole("button", { name: "Save draft" }).click();
		expect((await request).postData()).toContain(`"publicationDate":"${today}"`);
		await context.close();
	});
}
