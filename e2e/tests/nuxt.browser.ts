import { nuxtUrl } from "../server/env.ts";
import { expect, getTitle, test } from "./fixtures.ts";

/** The admin ui in vue, and the react components in it. */
test.use({ baseURL: nuxtUrl });

test("the sign-in page works without javascript", async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();

	await page.goto("/admin/login?error=denied");
	await expect(page.getByRole("alert")).toHaveText("Sign-in was cancelled.");
	await page.getByRole("link", { name: "Sign in with GitHub" }).click();
	await expect(page).toHaveTitle("GitHub");
	await context.close();
});

test("a draft is saved in the editor, and found in the lists", async ({ editor }) => {
	const warnings: Array<string> = [];
	editor.on("console", (message) => {
		if (["error", "warning"].includes(message.type())) {
			warnings.push(message.text());
		}
	});
	const main = editor.getByRole("main");
	const navigation = editor.getByRole("navigation", { name: "CMS" });

	await expect(navigation.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
		"aria-current",
		"page",
	);

	await navigation.getByRole("link", { name: "News" }).click();
	const entries = main.getByRole("list").getByRole("link");
	await expect(entries.first()).toBeVisible();
	/** Other tests publish news too. */
	const count = await entries.count();
	await main.getByRole("link", { name: "New entry" }).click();
	await getTitle(editor).fill("Älter");
	await editor.getByRole("button", { name: "Save draft" }).click();
	/** The page of the new entry. */
	await expect(main).toContainText("Draft, not published yet");
	await expect(editor).not.toHaveURL(/\/new$/);

	await editor.goto("/admin");
	await main.getByRole("link", { name: /^Älter/ }).click();
	await expect(getTitle(editor)).toHaveValue("Älter");
	await expect(navigation.getByRole("link", { name: "News" })).toHaveAttribute(
		"aria-current",
		"page",
	);

	await editor.goto("/admin/collections/news");
	const search = main.getByRole("searchbox", { name: "Search entries" });
	await expect(entries).toHaveCount(count + 1);
	await search.fill("alter");
	await expect(entries).toHaveCount(1);
	await expect(main.getByRole("status")).toHaveText(`1 of ${String(count + 1)} entries`);
	await main.getByRole("button", { name: "Clear search" }).click();
	await expect(entries).toHaveCount(count + 1);

	/** The styles of ui sdk are not overridden by the ones of the react components. */
	await expect(main.getByRole("combobox", { name: "Show" })).toHaveCSS("border-top-width", "1px");
	await expect(main.getByRole("link", { name: "New entry" })).toHaveCSS("padding-left", "12px");
	await main.getByRole("combobox", { name: "Show" }).click();
	await editor.getByRole("option", { name: /^Not published yet/ }).click();
	await expect(entries).toHaveCount(1);
	await expect(editor).toHaveURL("/admin/collections/news?status=draft");
	await entries.click();
	await expect(getTitle(editor)).toHaveValue("Älter");
	await editor.goBack();
	await expect(entries).toHaveCount(1);

	await search.fill("no such entry");
	await main.getByRole("button", { name: "Show all entries" }).click();
	await expect(search).toBeFocused();
	await expect(entries).toHaveCount(count + 1);
	await expect(editor).toHaveURL("/admin/collections/news");

	expect(warnings).toEqual([]);
});

test("the navigation is in a drawer on narrow viewports", async ({ editor }) => {
	await editor.setViewportSize({ width: 390, height: 800 });
	const navigation = editor.getByRole("navigation", { name: "CMS" });

	for (const url of ["/admin", "/admin/media"]) {
		await editor.goto(url);
		await expect(navigation).toBeHidden();
		const trigger = editor.getByRole("button", { name: "Open navigation" });
		await trigger.click();
		await expect(navigation).toBeVisible();
		await editor.keyboard.press("Escape");
		await expect(navigation).toBeHidden();
		await expect(trigger).toBeFocused();
	}

	await editor.getByRole("button", { name: "Open navigation" }).click();
	await editor.getByRole("button", { name: "Sign out" }).click();
	await expect(editor).toHaveURL("/admin/login");
});

test("the styles of the site do not apply to the admin ui", async ({ editor }) => {
	const getBodySize = () =>
		editor.evaluate(() => window.getComputedStyle(document.body).maxInlineSize);

	for (const path of ["/", "/about", "/news/hello-world"]) {
		const response = await editor.goto(path);
		expect(response?.status()).toBe(200);
		await expect(editor.getByRole("heading", { level: 1 })).not.toBeEmpty();
	}
	expect(await getBodySize()).toBe("720px");

	/** Loads the page anew. */
	await editor.getByRole("link", { name: "Admin" }).click();
	await expect(editor.getByRole("heading", { name: "Dashboard" })).toBeVisible();
	expect(await getBodySize()).toBe("none");

	/** The editor is loaded later, and vite would add the styles of the site again. */
	await editor.goto("/admin/collections/news/entries/hello-world");
	await expect(getTitle(editor)).toBeVisible();
	expect(await getBodySize()).toBe("none");

	const response = await editor.goto("/admin/unknown");
	expect(response?.status()).toBe(404);
});

test("pages of the site itself have the layout of the admin ui", async ({ editor, browser }) => {
	await editor.goto("/admin");
	const navigation = editor.getByRole("navigation", { name: "CMS" });
	await navigation.getByRole("link", { name: "Authors" }).click();

	await expect(editor).toHaveTitle("Authors | Example CMS");
	await expect(navigation.getByRole("link", { name: "Authors" })).toHaveAttribute(
		"aria-current",
		"page",
	);
	await expect(editor.getByRole("cell", { name: "Jane Doe" })).toBeVisible();
	expect(await editor.evaluate(() => window.getComputedStyle(document.body).maxInlineSize)).toBe(
		"none",
	);

	/** But the styles of the page itself do. */
	await expect(editor.getByRole("heading", { name: "Authors" })).toHaveCSS("font-weight", "600");

	const visitor = await browser.newPage();
	await visitor.goto("/admin/authors");
	await expect(visitor).toHaveURL(/\/admin\/login/);
	expect((await visitor.request.get("/api/authors")).status()).toBe(401);
	expect((await visitor.request.get("/api/cms/admin-navigation?url=/admin")).status()).toBe(401);
	await visitor.close();
});
