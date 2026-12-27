import { describe, expect, test } from "bun:test";

import {
	loadCollection,
	loadDashboard,
	loadEntry,
	loadLogin,
	loadMediaEntry,
	loadMediaLibrary,
	loadNewEntry,
	loadSingleton,
} from "../src/admin/pages.ts";
import type { Actor } from "../src/auth/types.ts";
import type { EntryTarget } from "../src/writer.ts";
import { getCmsFixture } from "./translations-fixture.ts";

const identity = { name: "Jane", email: "jane@example.org" };
const target: EntryTarget = { kind: "collection", collection: "news", id: "both" };

function createActor(role: Actor["role"]): Actor {
	return { role, identity };
}

describe("changing content", () => {
	test("is refused for contributors if it changes the website, before anything is written", async () => {
		const { cms } = getCmsFixture();
		const { published } = await cms.drafts.load(target);
		const { revision, data } = published;
		const actor = createActor("contributor");

		expect(data).toBeDefined();

		const results = [
			await cms.drafts.publish({ target, data, revision, actor }),
			await cms.drafts.publish({ target, data, revision, actor, locale: "de" }),
			await cms.drafts.remove({ target, revision, actor }),
			await cms.getMedia().remove({ id: "photo", revision, actor }),
		];

		for (const result of results) {
			expect(result.isErr() && result.error._tag).toBe("ForbiddenError");
		}

		expect(await cms.drafts.load(target)).toEqual({ published, draft: undefined });
	});

	test("lets contributors save, and discard, drafts", async () => {
		const { cms } = getCmsFixture();
		const { published } = await cms.drafts.load(target);
		const actor = createActor("contributor");
		const saved = await cms.drafts.save({ target, ...published, actor });

		const { revision } = saved.unwrap();

		expect((await cms.drafts.discard({ target, revision, actor })).isOk()).toBe(true);
	});

	test.each(["editor", "system"] as const)("lets the role %s publish and delete", async (role) => {
		const { cms } = getCmsFixture();
		const { published } = await cms.drafts.load(target);
		const actor = createActor(role);
		const { revision } = (await cms.drafts.publish({ target, ...published, actor })).unwrap();

		expect((await cms.drafts.remove({ target, revision, actor })).isOk()).toBe(true);
		expect((await cms.drafts.load(target)).published.data).toBeUndefined();
	});
});

test("loads no admin page without a session, and returns to it after signing in", async () => {
	const { cms } = getCmsFixture();
	const pages = {
		"/admin": await loadDashboard(cms, undefined),
		"/admin/media": await loadMediaLibrary(cms, undefined),
		"/admin/media/photo": await loadMediaEntry(cms, undefined, { id: "photo" }),
		"/admin/collections/news": await loadCollection(cms, undefined, { collection: "news" }),
		"/admin/collections/news/new": await loadNewEntry(cms, undefined, { collection: "news" }),
		"/admin/collections/news/entries/both": await loadEntry(cms, undefined, {
			collection: "news",
			id: "both",
		}),
		"/admin/singletons/home": await loadSingleton(cms, undefined, { singleton: "home" }),
	};

	for (const [path, page] of Object.entries(pages)) {
		expect(page).toEqual({
			type: "redirect",
			location: `/admin/login?returnTo=${encodeURIComponent(path)}`,
		});
	}

	const login = loadLogin(cms, undefined, {
		brand: { name: "Example" },
		searchParams: new URLSearchParams(),
	});

	expect(login.type).toBe("ok");
});
