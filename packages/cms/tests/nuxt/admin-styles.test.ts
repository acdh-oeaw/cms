import { expect, test } from "bun:test";

import { removeSiteStyles } from "../../src/nuxt/runtime/admin-styles.ts";

const siteHead = [
	'<title>Page</title><link rel="stylesheet" href="/entry.css" crossorigin>',
	'<link rel="preload" as="style" href="/a.css"><link rel="preload" as="script" href="/a.js">',
	'<style>body { color: red; }</style><link rel="icon" href="/logo.svg">',
];

test("removes the styles of the site from pages of the admin ui", () => {
	const html = { head: [...siteHead, '<style data-acdh-cms="">a > b {}</style>'] };

	removeSiteStyles(html);

	expect(html.head).toEqual([
		"<title>Page</title>",
		'<link rel="preload" as="script" href="/a.js">',
		'<link rel="icon" href="/logo.svg">',
		'<style data-acdh-cms="">a > b {}</style>',
	]);
});

test("does not change other pages", () => {
	const html = { head: [...siteHead] };

	removeSiteStyles(html);

	expect(html.head).toEqual(siteHead);
});
