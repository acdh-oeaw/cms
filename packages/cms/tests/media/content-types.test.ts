import { expect, test } from "bun:test";

import { getUploadContentType } from "../../src/shared/content-types.ts";

test("uses the extension of files whose type the browser does not know", () => {
	expect(getUploadContentType({ name: "a.png", type: "image/png" })).toBe("image/png");
	expect(getUploadContentType({ name: "a.RMD", type: "" })).toBe("text/x-r-markdown");
	expect(getUploadContentType({ name: "a.zip", type: "application/x-zip-compressed" })).toBe(
		"application/zip",
	);
	expect(getUploadContentType({ name: "a.csv", type: "application/vnd.ms-excel" })).toBe(
		"text/csv",
	);
	expect(getUploadContentType({ name: "a.wav", type: "audio/x-wav" })).toBe("audio/wav");
	expect(getUploadContentType({ name: "a.wav", type: "audio/vnd.wave" })).toBe("audio/wav");
	expect(getUploadContentType({ name: "a.m4a", type: "audio/x-m4a" })).toBe("audio/mp4");
	expect(getUploadContentType({ name: "a.exe", type: "application/x-msdownload" })).toBeUndefined();
	expect(getUploadContentType({ name: "zip", type: "" })).toBeUndefined();
	/** Images are shown by browsers, so they have to know their type. */
	expect(getUploadContentType({ name: "a.png", type: "text/html" })).toBeUndefined();
});
