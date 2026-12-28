import { expect, test } from "bun:test";

import { getPreviewUrl } from "../src/schema/preview.ts";
import { defineConfig } from "../src/schema/public.ts";

test.each([
	["/", "/?preview", "/preview?preview"],
	["/news/hello", "/news/hello?preview", "/preview/news/hello?preview"],
	["/events?past", "/events?past&preview", "/preview/events?past&preview"],
	["https://example.org/a", "https://example.org/a?preview", "https://example.org/a?preview"],
])("links to the preview of %s", (url, preview, belowPath) => {
	expect(getPreviewUrl({}, url)).toBe(preview);
	expect(getPreviewUrl({ previewPath: "/preview" }, url)).toBe(belowPath);
});

test("only accepts a path for previews which the site can use", () => {
	expect(defineConfig({ collections: {}, previewPath: "/site/preview" }).previewPath).toBe(
		"/site/preview",
	);

	for (const previewPath of ["preview", "/", "/preview/", "//example.org", "/admin/preview"]) {
		expect(() => defineConfig({ collections: {}, previewPath })).toThrow("previewPath");
	}
});
