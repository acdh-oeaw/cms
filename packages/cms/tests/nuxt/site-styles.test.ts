import { expect, test } from "bun:test";

import { disableSiteStyles, getSiteStyles } from "../../src/nuxt/site-styles.ts";

const adminStyles = '<style data-acdh-cms="">a > b {}</style>';

test("disables the global styles of the site in the admin ui", () => {
	const files = getSiteStyles({
		"entry.js": { css: ["entry.a1.css"], isEntry: true },
		"page.vue": { css: ["page.b2.css"] },
	});
	const page = '<link rel="stylesheet" href="/_nuxt/page.b2.css">';

	expect(
		disableSiteStyles(
			[`<title>A</title><link rel="stylesheet" href="/_nuxt/entry.a1.css">${page}`, adminStyles],
			files,
		),
	).toEqual([
		`<title>A</title><link media="not all" rel="stylesheet" href="/_nuxt/entry.a1.css">${page}`,
		adminStyles,
	]);
});

test("only keeps the styles of components in development", () => {
	const component =
		'<link rel="stylesheet" href="/_nuxt/page.vue?vue&type=style&index=0&lang.css">';

	expect(
		disableSiteStyles(
			[`<link rel="stylesheet" href="/_nuxt/site.css">${component}`, adminStyles],
			undefined,
		),
	).toEqual([
		`<link media="not all" rel="stylesheet" href="/_nuxt/site.css">${component}`,
		adminStyles,
	]);
});

test("does not change other pages", () => {
	const head = ['<link rel="stylesheet" href="/_nuxt/entry.a1.css">'];

	expect(disableSiteStyles(head, ["entry.a1.css"])).toEqual(head);
});
