import { afterEach, expect, spyOn, test } from "bun:test";

import { createEntryClient } from "../src/editor/client.ts";

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => {
	fetchSpy.mockReset();
});

test("sends changes to the url of the entry", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b" }));

	const client = createEntryClient({ kind: "collection", collection: "news", id: "hello" });
	const result = await client.saveDraft({ data: { title: "Hello" }, revision: "a" });

	expect(result).toEqual({ ok: true, data: { revision: "b" } });

	const [url, init] = fetchSpy.mock.calls[0]!;
	expect(url).toBe("/api/cms/collections/news/entries/hello/draft");
	expect(init?.method).toBe("PUT");
	expect(JSON.parse(init?.body as string)).toEqual({ data: { title: "Hello" }, revision: "a" });
});

test("returns errors of the api, also without a json body", async () => {
	const client = createEntryClient({ kind: "singleton", singleton: "home" });

	fetchSpy.mockResolvedValueOnce(Response.json({ code: "entry-changed" }, { status: 409 }));
	expect(await client.discardDraft({ revision: "a" })).toEqual({
		ok: false,
		error: { code: "entry-changed", status: 409 },
	});

	fetchSpy.mockResolvedValueOnce(new Response("Bad gateway", { status: 502 }));
	expect(await client.remove({ revision: "a" })).toEqual({
		ok: false,
		error: { code: "unknown", status: 502 },
	});
});
