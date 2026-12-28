import { describe, expect, test } from "bun:test";
import * as v from "valibot";

import { getErrorMessage, getIssueMessage } from "../src/admin/shared/messages.ts";
import { validate } from "../src/editor/form.ts";
import { EntryIdSchema, multiSelect } from "../src/schema/fields.ts";

describe("reasons of issues", () => {
	function getReasons(schema: v.GenericSchema, data: unknown) {
		return validate(schema, data).map((issue) => issue.reason);
	}

	test("have a code, with values", () => {
		expect(getReasons(v.object({ title: v.string() }), {})).toEqual([{ code: "required" }]);
		expect(getReasons(v.pipe(v.string(), v.minLength(1)), "")).toEqual([{ code: "required" }]);
		expect(getReasons(v.pipe(v.string(), v.maxLength(2)), "abc")).toEqual([
			{ code: "max-length", max: 2 },
		]);
		expect(getReasons(v.pipe(v.number(), v.minValue(1)), 0)).toEqual([
			{ code: "invalid", expected: ">=1" },
		]);
		expect(
			getReasons(
				v.pipe(
					v.string(),
					v.check(() => false),
				),
				"a",
			),
		).toEqual([{ code: "invalid" }]);
	});

	test("have a code for validations of the package, whose errors are readable elsewhere", () => {
		const { schema } = multiSelect({ label: "Tags", options: [{ value: "a", label: "A" }] });

		expect(getReasons(EntryIdSchema, "A b")).toEqual([{ code: "slug" }]);
		expect(getReasons(schema, ["a", "a"])).toEqual([{ code: "duplicates" }]);
		expect(v.safeParse(schema, ["a", "a"]).issues?.[0].message).toBe(
			"Must not contain duplicates.",
		);
	});

	test("keep the messages of the config", () => {
		const schema = v.pipe(v.string(), v.minLength(1, "Bitte ausfüllen."));
		const [reason] = getReasons(schema, "");

		expect(reason).toEqual({ code: "custom", message: "Bitte ausfüllen." });
		expect(getIssueMessage(reason!)).toBe("Bitte ausfüllen.");
	});
});

test("names the fields two people changed, with their language", () => {
	const fields = [{ label: "Title", locale: "de" }, { label: "Date" }];

	expect(
		getErrorMessage({ code: "merge-conflict", fields, status: 409 }, { de: { label: "Deutsch" } }),
	).toContain("“Title” (Deutsch), “Date”");
});
