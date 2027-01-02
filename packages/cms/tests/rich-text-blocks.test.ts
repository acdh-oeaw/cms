import { expect, test } from "bun:test";

import {
	filterImages,
	filterMedia,
	getBlockIssues,
	getBlockText,
	hasHeadings,
	setBlockValue,
} from "../src/editor/public.ts";
import * as v from "valibot";

import { block, fields, optional } from "../src/schema/public.ts";

const button = block({
	label: "Button",
	fields: {
		label: fields.text({ label: "Label", validation: [v.minLength(1)] }),
		note: optional(fields.text({ label: "Note" })),
	},
});

test("cleared optional fields of a block are reset", () => {
	const attributes = { label: "Read more", note: "New" };

	expect(setBlockValue(button, attributes, ["label"], "Read")).toEqual({
		label: "Read",
		note: "New",
	});

	const cleared = setBlockValue(button, attributes, ["note"], undefined);
	expect(Object.keys(cleared)).toContain("note");
	expect(cleared.note).toBeUndefined();
});

test("a block is validated on its own", () => {
	expect(getBlockIssues(button, { label: "Read more" }).size).toBe(0);
	expect([...getBlockIssues(button, { label: "" }).keys()]).toEqual(["label"]);
	expect(getBlockText(button, { label: "Read more" })).toBe("Read more");
	expect(getBlockText(button, { label: "" })).toBe("");
});

test("only images are offered, by title", () => {
	const image = { id: "a", label: "A Photo", contentType: "image/png" };
	const document = { id: "b", label: "A photo", contentType: "application/pdf" };

	expect(filterImages([image, document], "")).toEqual([image]);
	expect(filterImages([image, document], " photo ")).toEqual([image]);
	expect(filterImages([image, document], "other")).toEqual([]);
});

test("files are found by label, and keywords, without accents, and in any order", () => {
	const map = { id: "a", label: "Karte", keywords: "map.svg Ein Plan von Österreich" };
	const photo = { id: "b", label: "photo.png" };

	expect(filterMedia([map, photo], "")).toEqual([map, photo]);
	expect(filterMedia([map, photo], "osterreich KARTE")).toEqual([map]);
	expect(filterMedia([map, photo], "map.svg")).toEqual([map]);
	expect(filterMedia([map, photo], "karte photo")).toEqual([]);
});

test("files have no headings to link to", () => {
	expect(hasHeadings("pages")).toBe(true);
	expect(hasHeadings("media")).toBe(false);
});
