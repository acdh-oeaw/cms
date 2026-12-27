import { expect, test } from "bun:test";

import type { Path } from "../src/editor/form.ts";
import { renderToStaticMarkup } from "react-dom/server";

import {
	FieldsControl,
	FormContext,
	GetValueContext,
	type FormContextValue,
} from "../src/admin/components/field-control.tsx";
import { getTextLanguage } from "../src/editor/language.ts";
import { OriginalValue } from "../src/admin/components/original-value.tsx";
import { block, fields } from "../src/schema/public.ts";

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

function render(path: Array<string>, compare?: Record<string, unknown>): string {
	const translation: FormContextValue["translation"] = {
		locales: { ar: { label: "Arabic" }, de: { label: "German" } },
		locale: "ar",
		onSelectLocale() {},
		entryLocales: ["ar"],
		compareLocale: compare != null ? "de" : undefined,
		onCompare() {},
		onCopyField() {},
		copies: {},
	};

	const getValue = (path: Path): unknown =>
		path.at(-2) === "de" ? compare?.[path.at(-1)!] : undefined;

	return renderToStaticMarkup(
		<GetValueContext value={getValue}>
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
			</FormContext>
		</GetValueContext>,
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

test("shows the value in another language next to translated fields", () => {
	expect(render(["translations", "ar"])).not.toContain("in German");

	const html = render(["translations", "ar"], { title: "Titel", link: { text: "Text", href: "" } });

	expect(html).toMatch(/aria-label="Title in German".*lang="de" dir="ltr".*Titel/);
	expect(html).toContain('aria-label="Link in German"');
	/** Fields which are not translated have nothing to compare. */
	expect(render([], { title: "Titel" })).not.toContain("in German");
});

test("says so when there is nothing in the other language", () => {
	expect(render(["translations", "ar"], {})).toMatch(/aria-label="Title in German".*Empty/);
});

test("shows rich text without links, and with the values of blocks", () => {
	const field = fields.richText({
		label: "Content",
		marks: ["bold", "link"],
		blocks: { note: block({ label: "Note", fields: { text: fields.text({ label: "Text" }) } }) },
	});
	const value = {
		type: "doc",
		content: [
			{
				type: "paragraph",
				content: [
					{ type: "text", text: "A", marks: [{ type: "bold" }] },
					{ type: "text", text: "B", marks: [{ type: "link", attrs: { href: "entry:news/b" } }] },
				],
			},
			{ type: "note", attrs: { text: "C" } },
		],
	};
	const html = renderToStaticMarkup(
		<OriginalValue
			field={field}
			value={value}
			isEmpty={false}
			locale="de"
			options={{ label: "German" }}
		/>,
	);

	expect(html).toContain("<p><strong>A</strong><u>B</u></p>");
	expect(html).not.toContain("<a");
	expect(html).toMatch(/Text<\/dt>.*C/);
});
