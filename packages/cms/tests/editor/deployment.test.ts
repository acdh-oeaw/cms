import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import type { DeploymentStatus } from "../../src/deployments/types.ts";
import type { ApiResult } from "../../src/editor/client.ts";
import { createDeploymentTracker } from "../../src/editor/deployment.ts";

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

const entry = "collections/news/hello";
const start = { entry, revision: "a" };

let storage: Map<string, string>;
let page: { hidden: boolean; onVisibilityChange?: () => void };
/** What the server responds with, or `undefined` without a connection. */
let response: { status?: DeploymentStatus } | undefined;
let requests: Array<string>;

function open(name: string | undefined = entry) {
	const changes: Array<DeploymentStatus | undefined> = [];
	const tracker = createDeploymentTracker({
		entry: name,
		load(revision): Promise<ApiResult<{ status?: DeploymentStatus }>> {
			requests.push(revision);

			return response != null
				? Promise.resolve({ ok: true, data: response })
				: Promise.reject(new TypeError("Failed to fetch"));
		},
		onChange: (status) => changes.push(status),
	});

	return { tracker, changes, disconnect: tracker.connect() };
}

/** In steps, since the next request is only scheduled after the last one. */
async function wait(seconds: number): Promise<void> {
	for (let second = 0; second < seconds; second++) {
		jest.advanceTimersByTime(1000);

		for (let tick = 0; tick < 5; tick++) {
			// oxlint-disable-next-line no-await-in-loop
			await Promise.resolve();
		}
	}
}

beforeEach(() => {
	jest.useFakeTimers();
	storage = new Map();
	page = { hidden: false };
	response = {};
	requests = [];

	globalThis.window = {
		sessionStorage: {
			getItem: (key: string) => storage.get(key) ?? null,
			setItem: (key: string, value: string) => storage.set(key, value),
			removeItem: (key: string) => storage.delete(key),
		},
	} as unknown as typeof globalThis.window;
	globalThis.document = {
		get hidden() {
			return page.hidden;
		},
		addEventListener(_type: string, listener: () => void) {
			page.onVisibilityChange = listener;
		},
		removeEventListener() {
			page.onVisibilityChange = undefined;
		},
	} as unknown as Document;
});

afterEach(() => {
	jest.useRealTimers();
	globalThis.window = originalWindow;
	globalThis.document = originalDocument;
});

test("follows a deployment until it is done, less often after a while", async () => {
	const { tracker, changes } = open();
	await wait(10);
	expect(requests).toEqual([]);

	tracker.start(start);
	expect(changes).toEqual(["pending"]);

	response = { status: "pending" };
	await wait(120);
	const first = requests.length;
	expect(first).toBeWithin(20, 26);
	await wait(120);
	expect(requests.length - first).toBeWithin(7, 10);

	response = { status: "ready" };
	await wait(15);
	expect(changes).toEqual(["pending", "ready"]);

	const last = requests.length;
	await wait(60);
	expect(requests).toHaveLength(last);
});

test("gives up if nothing is known, but not because of a missing connection later", async () => {
	const { tracker, changes } = open();

	tracker.start(start);
	await wait(50);
	expect(changes).toEqual(["pending"]);
	await wait(20);
	expect(changes).toEqual(["pending", undefined]);

	tracker.start({ entry, revision: "b" });
	response = { status: "pending" };
	await wait(10);
	response = undefined;
	await wait(300);
	response = { status: "failed" };
	await wait(15);
	expect(changes).toEqual(["pending", undefined, "pending", "failed"]);

	tracker.start({ entry, revision: "c" });
	response = { status: "pending" };
	await wait(31 * 60);
	expect(changes.slice(4)).toEqual(["pending", undefined]);
});

test("pauses while the page is hidden, and asks right away when it is shown again", async () => {
	const { tracker, changes } = open();

	tracker.start(start);
	page.hidden = true;
	page.onVisibilityChange!();
	await wait(300);
	expect(requests).toEqual([]);

	response = { status: "ready" };
	page.hidden = false;
	page.onVisibilityChange!();
	await wait(1);
	expect(changes).toEqual(["pending", "ready"]);
});

test("continues on the page a new entry is shown on, but not for others", async () => {
	const { tracker, disconnect } = open(undefined);
	tracker.start(start);
	disconnect();

	expect(open("collections/news/other").tracker.initialStatus).toBeUndefined();

	const next = open();
	expect(next.tracker.initialStatus).toBe("pending");
	response = { status: "ready" };
	await wait(1);
	expect(requests).toEqual(["a"]);
	expect(next.changes).toEqual(["ready"]);
	expect(open().tracker.initialStatus).toBeUndefined();
});

test("follows a deployment without storage, e.g. when it is full", async () => {
	const fail = () => {
		throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
	};
	Object.assign(window.sessionStorage, { setItem: fail, removeItem: fail });

	const { tracker, changes } = open();
	tracker.start(start);
	response = { status: "ready" };
	await wait(10);
	expect(changes).toEqual(["pending", "ready"]);
});
