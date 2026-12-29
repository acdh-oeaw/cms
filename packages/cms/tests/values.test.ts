import { expect, test } from "bun:test";

import {
	getCommentFieldLabel,
	getMissingReferencesMessage,
	getResolvedMessage,
	getUnchangedMessage,
} from "../src/admin/shared/messages.ts";
import { diffRichText, getFieldValues, getValueText, removeLinks } from "../src/editor/public.ts";
import { type RichTextDocument, block, fields, optional } from "../src/schema/public.ts";

const text = (label: string) => fields.text({ label });
const options = [
	{ value: "a", label: "Option A" },
	{ value: "b", label: "Option B" },
];
const referenceOptions = { pages: [{ id: "about", label: "About" }] };

test("only fields with a value are shown, and translations by language", () => {
	const hero = block({
		label: "Hero",
		fields: {
			image: text("Image"),
			note: optional(text("Note")),
			isWide: fields.boolean({ label: "Wide" }),
		},
	});

	expect(
		getFieldValues(hero.storedFields, { image: "a", note: "", isWide: false }).map(
			({ name, value, locale }) => [name, value, locale],
		),
	).toEqual([
		["image", "a", undefined],
		["isWide", false, undefined],
	]);
	expect(getFieldValues(hero.storedFields, undefined)).toEqual([]);

	const translated = {
		translations: fields.object({
			label: "Translations",
			fields: { de: fields.object({ label: "de", fields: { title: text("Title") } }) },
		}),
	};
	expect(getFieldValues(translated, { translations: { de: { title: "Hallo" } } })).toMatchObject([
		{ name: "translations.de", locale: "de", value: { title: "Hallo" } },
	]);
});

test("values are shown with their labels", () => {
	const reference = fields.reference({ label: "Page", collection: "pages" });

	expect(getValueText(reference, "about", referenceOptions)).toBe("About");
	expect(getValueText(reference, "gone", referenceOptions)).toBe("gone");
	expect(getValueText(fields.select({ label: "One", options, defaultValue: "a" }), "b", {})).toBe(
		"Option B",
	);
	expect(getValueText(fields.multiSelect({ label: "Some", options }), ["b", "a"], {})).toBe(
		"Option A, Option B",
	);
	expect(getValueText(fields.boolean({ label: "Wide" }), false, {})).toBe("No");
});

test("links are compared by where they lead to", () => {
	const create = (href: string): RichTextDocument => {
		return {
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: [{ type: "text", text: "A link", marks: [{ type: "link", attrs: { href } }] }],
				},
				{ type: "paragraph" },
			],
		};
	};
	const parts = diffRichText(
		create("entry:pages/about"),
		create("https://a.org"),
		referenceOptions,
	);

	expect(parts.map(({ type }) => type)).toEqual(["removed", "added"]);
	expect(JSON.stringify(parts[0])).toContain(" (About)");
	expect(JSON.stringify(parts[1])).toContain(" (https://a.org)");
	expect(JSON.stringify(removeLinks(parts[1]!.items))).not.toContain('"link"');
});

test("describes changes, versions, and comments", () => {
	const tags = fields.array(text("Tag"), { label: "Tags" });

	expect(getUnchangedMessage(tags, 1)).toBe("1 unchanged item");
	expect(getUnchangedMessage(fields.richText({ label: "Content" }), 2)).toBe(
		"2 unchanged paragraphs or blocks",
	);
	expect(
		getMissingReferencesMessage(
			[
				{ collection: "people", id: "joe" },
				{ collection: "other", id: "x" },
			],
			{ people: "People" },
		),
	).toContain("People “joe”, other “x”.");
	expect(getCommentFieldLabel(undefined)).toBe("About something which was removed");

	const comment = {
		id: "1",
		author: "ed",
		at: "2026-12-01T10:00:00Z",
		text: "Hi",
		canRemove: true,
	};
	expect(getResolvedMessage(comment)).toBeUndefined();
	expect(getResolvedMessage({ ...comment, resolvedAt: comment.at, resolvedBy: "jo" })).toMatch(
		/^Resolved by jo, 1 Dec 2026/,
	);
});
