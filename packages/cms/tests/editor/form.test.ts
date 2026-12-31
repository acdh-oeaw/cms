import { expect, test } from "bun:test";
import * as v from "valibot";

import { canStayEmpty } from "../../src/editor/form.ts";
import { fields, optional } from "../../src/schema/index.ts";

test("marks what can stay empty as optional, including lists without a minimum", () => {
	const text = fields.text({ label: "Text" });
	const options = [{ value: "a", label: "A" }];

	expect(canStayEmpty(fields.array(text, { label: "Tags" }))).toBe(true);
	expect(canStayEmpty(fields.multiSelect({ label: "Topics", options }))).toBe(true);
	expect(canStayEmpty(fields.blocks({ label: "Sections", blocks: {} }))).toBe(true);
	expect(canStayEmpty(optional(text))).toBe(true);

	expect(canStayEmpty(fields.array(text, { label: "Editors", validation: [v.minLength(1)] }))).toBe(
		false,
	);
	expect(canStayEmpty(text)).toBe(false);
	expect(canStayEmpty(fields.object({ label: "Group", fields: {} }))).toBe(false);
});
