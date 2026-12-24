import { expect, test } from "bun:test";

import { getSummary, hasLongFields } from "../src/admin/components/collapsible.tsx";
import { fields } from "../src/schema/public.ts";

const paragraph = (text: string) => {
	return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
};

test("summarises an item with its first text, or else the title of what it references", () => {
	const item = {
		image: fields.image({ label: "Image" }),
		url: fields.url({ label: "Url" }),
		title: fields.text({ label: "Title" }),
		caption: fields.richText({ label: "Caption" }),
	};
	const options = { media: [{ id: "a", label: "A photo" }] };

	expect(
		getSummary(item, { image: "a", url: "/", title: "B", caption: paragraph("C") }, options),
	).toBe("B");
	expect(getSummary(item, { image: "a", title: "", caption: paragraph("C") }, options)).toBe("C");
	expect(getSummary(item, { image: "a", title: "" }, options)).toBe("A photo");
	expect(getSummary(item, { image: "missing" }, options)).toBeUndefined();
});

test("only items with lists, or long texts, can be collapsed", () => {
	const title = fields.text({ label: "Title" });
	const reference = fields.reference({ label: "Person", collection: "people" });

	expect(hasLongFields({ title, caption: fields.richText({ label: "Caption" }) })).toBe(false);
	expect(hasLongFields({ people: fields.array(reference, { label: "People" }) })).toBe(false);
	expect(hasLongFields({ text: fields.richText({ label: "Text", nodes: ["heading"] }) })).toBe(
		true,
	);
	expect(
		hasLongFields({
			links: fields.array(fields.object({ label: "Link", fields: { title } }), { label: "Links" }),
		}),
	).toBe(true);
});
