import { expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import {
	FieldsControl,
	FormContext,
	type FormContextValue,
} from "../src/admin/components/field-control.tsx";
import { getTextLanguage } from "../src/admin/components/language.ts";
import { fields } from "../src/schema/public.ts";

test("derives the language and direction from the name of a locale, or its language tag", () => {
	expect(getTextLanguage("de-AT", { label: "" })).toEqual({ lang: "de-AT", dir: "ltr" });
	expect(getTextLanguage("en_GB", { label: "" })).toEqual({ lang: "en-GB", dir: "ltr" });
	expect(getTextLanguage("ar", { label: "" })).toEqual({ lang: "ar", dir: "rtl" });
	expect(getTextLanguage("he", { label: "" })).toEqual({ lang: "he", dir: "rtl" });
	/** The script decides, not the language. */
	expect(getTextLanguage("az-Arab", { label: "" })?.dir).toBe("rtl");
	expect(getTextLanguage("arabic", { label: "", lang: "ar" })).toEqual({ lang: "ar", dir: "rtl" });
	expect(getTextLanguage("1", { label: "" })).toBeUndefined();
});

function render(path: Array<string>): string {
	const translation: FormContextValue["translation"] = {
		locales: { ar: { label: "Arabic" } },
		locale: "ar",
		onSelectLocale() {},
		entryLocales: ["ar"],
		getValue() {},
		onCopyField() {},
		copies: {},
	};

	return renderToStaticMarkup(
		<FormContext
			value={{
				issues: new Map(),
				showIssues: false,
				referenceOptions: {},
				collectionLabels: {},
				translation,
			}}
		>
			<FieldsControl
				fields={{
					title: fields.text({ label: "Title" }),
					link: fields.object({
						label: "Link",
						fields: {
							text: fields.textarea({ label: "Text" }),
							href: fields.url({ label: "Url" }),
						},
					}),
				}}
				path={path}
				value={{}}
				onChange={() => {}}
			/>
		</FormContext>,
	);
}

test("sets them on inputs for text in translated fields, also nested ones, but not on urls", () => {
	const html = render(["translations", "ar"]);

	expect(html.match(/<input[^>]*>/g)?.map((tag) => tag.includes('dir="rtl"'))).toEqual([
		true,
		false,
	]);
	expect(html).toMatch(/<textarea[^>]*lang="ar"/);
	expect(html).not.toMatch(/<label[^>]*lang=/);
	expect(render([])).not.toContain("lang=");
});
