import { afterEach, expect, spyOn, test } from "bun:test";

import type { Option } from "../../src/editor/options.ts";
import { createMediaUploadsStore } from "../../src/editor/media-uploads.ts";

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => {
	fetchSpy.mockReset();
});

test("uploads one file after another, and rejects unsupported ones", async () => {
	const option = { id: "report", label: "report.pdf" };

	fetchSpy.mockResolvedValueOnce(Response.json({ token: "t", url: "/upload", headers: {} }));
	fetchSpy.mockResolvedValueOnce(new Response());
	fetchSpy.mockResolvedValueOnce(Response.json(option));
	fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));

	const uploads = createMediaUploadsStore();
	const history: Array<string> = [];
	const uploaded: Array<Option> = [];
	uploads.subscribe(() => {
		const { uploads: items, isUploading } = uploads.getState();
		history.push([...items.map((item) => item.status), isUploading].join(" "));
	});

	await uploads.upload(
		[
			new File(["a"], "report.pdf", { type: "application/pdf" }),
			new File(["b"], "other.pdf", { type: "application/pdf" }),
			new File(["c"], "virus.exe"),
		],
		{ onUploaded: (option) => uploaded.push(option) },
	);

	expect(history).toEqual([
		"uploading uploading error true",
		"done uploading error true",
		"done error error false",
	]);
	expect(uploaded).toHaveLength(1);
	expect(uploads.getState().uploads.map((item) => item.status === "error" && item.error)).toEqual([
		false,
		{ code: "network" },
		{ code: "unsupported-file-type" },
	]);
});

test("only accepts images if asked to", async () => {
	const uploads = createMediaUploadsStore();

	await uploads.upload([new File(["a"], "report.pdf", { type: "application/pdf" })], {
		onlyImages: true,
	});

	expect(fetchSpy).not.toHaveBeenCalled();
	expect(uploads.getState()).toMatchObject({ uploads: [{ status: "error" }], isUploading: false });
});
