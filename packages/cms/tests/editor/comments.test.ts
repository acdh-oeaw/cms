import { afterEach, expect, spyOn, test } from "bun:test";

import { createCommentsStore } from "../../src/editor/comments.ts";

const fetchSpy = spyOn(globalThis, "fetch");

afterEach(() => {
	fetchSpy.mockReset();
});

const target = { kind: "collection", collection: "news", id: "a" } as const;
const comment = { id: "1", text: "A", author: "Jane", at: "2026-01-01T10:00:00Z", canRemove: true };

test("keeps the comments if a request fails", async () => {
	const store = createCommentsStore(target);

	fetchSpy.mockResolvedValueOnce(Response.json({ comments: [comment] }));
	await store.load();
	expect(store.getState()).toEqual({ comments: [comment], isBusy: false, error: undefined });

	fetchSpy.mockResolvedValueOnce(Response.json({ code: "no-comment" }, { status: 404 }));
	expect(await store.resolve("1")).toBe(false);
	expect(store.getState()).toMatchObject({
		comments: [comment],
		error: { code: "no-comment", status: 404 },
	});

	fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));
	expect(await store.add({ text: "B" })).toBe(false);
	expect(store.getState()).toMatchObject({ isBusy: false, error: { code: "network" } });
});

test("ignores comments which were loaded before one was added", async () => {
	const store = createCommentsStore(target);
	const { promise, resolve } = Promise.withResolvers<Response>();

	fetchSpy.mockReturnValueOnce(promise);
	fetchSpy.mockResolvedValueOnce(Response.json({ comments: [comment] }));

	const loading = store.load();
	const adding = store.add({ text: "A" });
	/** One change at a time. */
	expect(await store.add({ text: "A" })).toBe(false);
	expect(await adding).toBe(true);
	resolve(Response.json({ comments: [] }));
	await loading;

	expect(store.getState().comments).toEqual([comment]);
	expect(fetchSpy).toHaveBeenCalledTimes(2);
});
