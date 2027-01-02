import { afterEach, describe, expect, spyOn, test } from "bun:test";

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

test("reloads the page once all files are uploaded, but not if one was rejected", async () => {
	const originalWindow = globalThis.window;
	let reloads = 0;
	let url = "http://localhost/admin/media?q=summer&other=1";
	globalThis.window = {
		location: {
			get href() {
				return url;
			},
			reload() {
				reloads += 1;
			},
		},
		history: {
			replaceState(_state: unknown, _title: string, next: URL) {
				url = next.href;
			},
		},
	} as unknown as typeof globalThis.window;

	const report = new File(["a"], "report.pdf", { type: "application/pdf" });

	try {
		for (const files of [[report, new File(["b"], "virus.exe")], [report]]) {
			expect(reloads).toBe(0);
			fetchSpy.mockResolvedValueOnce(Response.json({ token: "t", url: "/upload", headers: {} }));
			fetchSpy.mockResolvedValueOnce(new Response());
			fetchSpy.mockResolvedValueOnce(Response.json({ id: "report", label: "report.pdf" }));
			// oxlint-disable-next-line no-await-in-loop
			await createMediaUploadsStore().upload(files);
		}

		expect(reloads).toBe(1);
		/** The search may not match the new file. */
		expect(url).toBe("http://localhost/admin/media?other=1");
	} finally {
		globalThis.window = originalWindow;
	}
});

describe("files which are in the media library already", () => {
	const existing = { id: "report", label: "report.pdf" };
	const file = new File(["a"], "copy.pdf", { type: "application/pdf" });

	function respondWithDuplicate() {
		fetchSpy.mockResolvedValueOnce(
			Response.json({ code: "file-exists", file: existing }, { status: 409 }),
		);
	}

	test("are not uploaded, and the existing one can be used", async () => {
		respondWithDuplicate();
		const store = createMediaUploadsStore();
		const uploaded: Array<Option> = [];

		await store.upload([file], { onUploaded: (option) => uploaded.push(option) });

		expect(JSON.parse(fetchSpy.mock.calls[0]![1]!.body as string)).toMatchObject({
			/** The sha-256 of "a". */
			hash: "ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb",
		});
		expect(store.getState()).toEqual({
			uploads: [{ name: "copy.pdf", status: "duplicate", existing }],
			isUploading: false,
		});
		expect(uploaded).toEqual([]);

		store.acceptExisting(0);
		/** Only once. */
		store.acceptExisting(0);

		expect(uploaded).toEqual([existing]);
		expect(fetchSpy).toHaveBeenCalledTimes(1);
	});

	test("can be uploaded anyway", async () => {
		respondWithDuplicate();
		const store = createMediaUploadsStore();
		const uploaded: Array<Option> = [];

		await store.upload([file], { onUploaded: (option) => uploaded.push(option) });

		fetchSpy.mockResolvedValueOnce(Response.json({ token: "t", url: "/upload", headers: {} }));
		fetchSpy.mockResolvedValueOnce(new Response());
		fetchSpy.mockResolvedValueOnce(Response.json({ id: "copy", label: "copy.pdf" }));
		await store.uploadAnyway(0);

		expect(JSON.parse(fetchSpy.mock.calls[1]![1]!.body as string)).toMatchObject({
			allowDuplicate: true,
		});
		expect(uploaded).toEqual([{ id: "copy", label: "copy.pdf" }]);
		expect(store.getState().uploads).toEqual([{ name: "copy.pdf", status: "done" }]);
	});
});
