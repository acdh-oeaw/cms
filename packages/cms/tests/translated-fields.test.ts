import { expect, test } from "bun:test";

import { getIn, getTranslationSources, isEmptyValue } from "../src/editor/public.ts";
import { fields } from "../src/schema/public.ts";

const locales = {
	en: { label: "English" },
	de: { label: "Deutsch" },
	fr: { label: "Français" },
};
const data = {
	translations: { en: { title: "Hello" }, de: { title: "Hallo" }, fr: { title: "" } },
};
const title = fields.text({ label: "Title" });

test("fields are copied from other languages which have a value", () => {
	const params = {
		path: ["translations", "de", "title"],
		getValue: (path: ReadonlyArray<number | string>) => getIn(data, path),
	};

	expect(getTranslationSources({ ...params, field: title }, locales)).toEqual([
		{ id: "en", label: "English", path: ["translations", "en", "title"] },
	]);
	expect(
		getTranslationSources({ ...params, field: { ...title, readOnly: true } }, locales),
	).toEqual([]);
});

test("rich text without any text is empty", () => {
	const content = fields.richText({ label: "Content" });

	expect(isEmptyValue(content, undefined)).toBe(true);
	expect(isEmptyValue(content, content.defaultValue())).toBe(true);
	expect(
		isEmptyValue(content, {
			type: "doc",
			content: [{ type: "paragraph", content: [{ type: "text", text: "A" }] }],
		}),
	).toBe(false);
	expect(isEmptyValue(title, "")).toBe(true);
});
