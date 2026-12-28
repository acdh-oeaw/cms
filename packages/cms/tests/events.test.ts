import { expect, test } from "bun:test";

import { createCms } from "../src/cms.ts";
import type { CmsEvent, EventHandler } from "../src/events.ts";
import { createMediaCollection } from "../src/shared/media-collection.ts";
import { collection, defineConfig, fields, singleton } from "../src/schema/index.ts";
import { createTestLogger } from "./helpers.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { title: fields.text({ label: "Title" }) },
		}),
	},
	singletons: {
		home: singleton({
			label: "Home",
			path: "content/home",
			fields: { title: fields.text({ label: "Title" }) },
		}),
	},
});

const ed = { role: "editor", identity: { name: "Ed", email: "ed@example.org" } } as const;
const con = { role: "contributor", identity: { name: "Con", email: "con@example.org" } } as const;
const target = { kind: "collection", collection: "news", id: "a" } as const;

function setup(onEvent?: EventHandler) {
	const events: Array<CmsEvent> = [];
	const { logger, logs } = createTestLogger();
	const cms = createCms({
		config,
		baseUrl: "https://example.org",
		storage: createMemoryStorage(),
		logger,
		auth: () => {
			throw new Error("unused");
		},
		onEvent:
			onEvent ??
			((event) => {
				events.push(event);
			}),
	});

	return { ...cms, events, logs };
}

test("tells about reviews, comments, and what was published, or deleted", async () => {
	const { drafts, comments, events } = setup();
	const event = {
		target,
		label: "A",
		url: "https://example.org/admin/collections/news/entries/a",
	};
	const take = () => events.splice(0);

	const saved = await drafts.save({ target, data: { title: "A" }, revision: "0", actor: con });
	expect(take()).toEqual([]);

	let { revision } = saved.unwrap();
	const requested = await drafts.requestReview({ target, revision, actor: con });
	revision = requested.unwrap();
	expect(take()).toEqual([{ ...event, type: "review-requested", actor: con.identity }]);

	const sentBack = await drafts.requestChanges({ target, revision, actor: ed, note: "Shorter." });
	revision = sentBack.unwrap();
	expect(take()).toEqual([
		{
			...event,
			type: "changes-requested",
			actor: ed.identity,
			requestedBy: con.identity,
			note: "Shorter.",
		},
	]);

	revision = (await drafts.approve({ target, revision, actor: ed })).unwrap();
	expect(take()).toMatchObject([{ type: "review-approved", requestedBy: con.identity }]);

	const comment = (await comments.add({ target, text: "Hi.", actor: con })).unwrap();
	expect(take()).toEqual([{ ...event, type: "comment-added", actor: con.identity, comment }]);
	expect(await comments.list(target)).toMatchObject([{ id: comment.id }]);

	const data = { title: "B" };
	const published = await drafts.publish({ target, data, revision, actor: ed });
	expect(take()).toEqual([{ ...event, label: "B", type: "published", actor: ed.identity }]);

	(await drafts.remove({ target, revision: published.unwrap().revision, actor: ed })).unwrap();
	expect(take()).toEqual([{ ...event, label: "B", type: "deleted", actor: ed.identity }]);
});

test("does not tell about what was refused, or drafts which are discarded", async () => {
	const { drafts, events } = setup();
	const saved = await drafts.save({ target, data: { title: "A" }, revision: "0", actor: con });
	const { revision } = saved.unwrap();

	expect((await drafts.publish({ target, revision, actor: con })).isErr()).toBe(true);
	expect((await drafts.approve({ target, revision, actor: ed })).isErr()).toBe(true);
	expect((await drafts.remove({ target, revision, actor: ed })).isOk()).toBe(true);
	expect(events).toEqual([]);
});

test("names singletons", async () => {
	const { drafts, events } = setup();
	const home = { kind: "singleton", singleton: "home" } as const;

	(await drafts.publish({ target: home, data: { title: "A" }, revision: "0", actor: ed })).unwrap();
	expect(events).toMatchObject([
		{ type: "published", label: "Home", url: "https://example.org/admin/singletons/home" },
	]);
});

test("nobody waits for the handler, and its errors are only logged", async () => {
	const publish = async (onEvent: EventHandler) => {
		const { drafts, logs } = setup(onEvent);
		const result = await drafts.publish({
			target,
			data: { title: "A" },
			revision: "0",
			actor: ed,
		});
		await Promise.resolve();

		return { isOk: result.isOk(), logs };
	};
	const error = new Error("no mail server");
	const failed = {
		isOk: true,
		logs: [{ level: "error", message: "Handling an event failed.", error }],
	};

	expect(await publish(() => Promise.reject(error))).toEqual(failed as never);
	expect(
		await publish(() => {
			throw error;
		}),
	).toEqual(failed as never);
	expect(await publish(() => new Promise(() => {}))).toEqual({ isOk: true, logs: [] });
});
