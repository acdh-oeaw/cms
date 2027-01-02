import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import * as v from "valibot";

import {
	type EntryEditorOptions,
	type EntryEditorStore,
	createEntryEditorStore,
} from "../../src/editor/entry-editor.ts";
import { collection, defineConfig, fields, singleton } from "../../src/schema/public.ts";

const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		people: collection({
			label: "People",
			path: "content/people",
			slug: { from: "name" },
			fields: {
				name: fields.text({ label: "Name", validation: [v.minLength(1)] }),
				role: fields.text({ label: "Role" }),
			},
			preview: ({ id }) => `/people/${id}`,
		}),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { date: fields.text({ label: "Date" }) },
			translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
			preview: ({ id, locale }) => `/${locale}/news/${id}`,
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

const originalWindow = globalThis.window;
const fetchSpy = spyOn(globalThis, "fetch");

let navigation: Array<string>;
let listeners: Map<string, (event: unknown) => void>;
let storage: Map<string, string>;

/** Only what the editor uses. There is no dom, and no framework. */
function openPage(url: string): void {
	const location = {
		href: `https://example.org${url}`,
		get search() {
			return new URL(this.href).search;
		},
		assign: (url: string) => navigation.push(url),
		reload: () => navigation.push("reload"),
	};

	globalThis.window = {
		location,
		history: {
			state: null,
			replaceState(_state: unknown, _title: string, url: URL) {
				location.href = url.href;
			},
		},
		sessionStorage: {
			getItem: (key: string) => storage.get(key) ?? null,
			setItem: (key: string, value: string) => storage.set(key, value),
			removeItem: (key: string) => storage.delete(key),
		},
		addEventListener: (type: string, listener: (event: unknown) => void) =>
			listeners.set(type, listener),
		removeEventListener: (type: string) => listeners.delete(type),
	} as unknown as typeof globalThis.window;
}

beforeEach(() => {
	navigation = [];
	listeners = new Map();
	storage = new Map();
	openPage("/admin");
});

afterEach(() => {
	fetchSpy.mockReset();
	globalThis.window = originalWindow;
});

const jane = { name: "Jane", role: "Editor" };

const requestedReview = {
	status: "requested",
	requestedBy: "Con",
	requestedAt: "2026-10-19T12:00:00.000Z",
} as const;

function edit(options: Partial<EntryEditorOptions> = {}): EntryEditorStore {
	return createEntryEditorStore({
		config,
		target: { kind: "collection", collection: "people", id: "jane" },
		revision: "a",
		initialData: jane,
		hasDraft: false,
		isPublished: true,
		publishedData: jane,
		referenceOptions: {},
		canPublish: true,
		...options,
	});
}

function editNews(options: Partial<EntryEditorOptions> = {}): EntryEditorStore {
	const data = {
		date: "2026",
		translations: { en: { title: "Hello" }, de: { title: "Hallo" } },
	};

	return edit({
		target: { kind: "collection", collection: "news", id: "hello" },
		initialData: data,
		publishedData: data,
		...options,
	});
}

function getRequest(index = 0): { url: string; method: string; body: unknown } {
	const [url, init] = fetchSpy.mock.calls[index]!;

	return {
		url: url as string,
		method: init!.method!,
		body: JSON.parse(init!.body as string) as unknown,
	};
}

test("tells subscribers about changes, and keeps everything else the same", () => {
	const editor = edit();
	const before = editor.getState();
	let calls = 0;
	const unsubscribe = editor.subscribe(() => {
		calls += 1;
	});

	expect(editor.getState()).toBe(before);
	expect(before.isDirty).toBe(false);

	editor.setValue(["role"], "Author");

	const after = editor.getState();
	expect(calls).toBe(1);
	expect(after).not.toBe(before);
	expect(after.isDirty).toBe(true);
	expect(after.getValue(["role"])).toBe("Author");
	expect(after.issues).toBe(before.issues);
	expect(after.entryLocales).toBe(before.entryLocales);

	editor.setValue(["role"], "Editor");
	expect(editor.getState().isDirty).toBe(false);

	unsubscribe();
	editor.setValue(["role"], "Author");
	expect(calls).toBe(2);
});

test("saves a draft, and goes on with its revision", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b" }));

	const editor = edit();
	expect(editor.getState().previewUrl).toBeUndefined();

	editor.setValue(["role"], "Author");
	const saved = editor.run("save");
	expect(editor.getState().status).toEqual({ type: "busy", action: "save" });

	/** Is not saved, and must not be lost either. */
	editor.setValue(["role"], "Publisher");
	await saved;

	expect(getRequest()).toEqual({
		url: "/api/cms/collections/people/entries/jane/draft",
		method: "PUT",
		body: { data: { name: "Jane", role: "Author" }, revision: "a" },
	});
	expect(editor.getState()).toMatchObject({
		data: { name: "Jane", role: "Publisher" },
		isDirty: true,
		hasDraft: true,
		siteUrl: "/people/jane",
		previewUrl: "/people/jane?preview",
		status: { type: "done", result: { action: "save", isIncomplete: false, isMerged: false } },
	});

	fetchSpy.mockResolvedValue(Response.json({ revision: "c" }));
	await editor.run("save");
	expect(getRequest(1).body).toMatchObject({ revision: "b" });
	expect(editor.getState().isDirty).toBe(false);
});

test("runs one action at a time", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b" }));

	const editor = edit();
	await Promise.all([editor.run("save"), editor.run("save")]);

	expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test("saves incomplete drafts, but does not publish them", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b" }));

	const editor = edit();
	editor.setValue(["name"], "");
	expect(editor.getState().showIssues).toBe(false);

	await editor.run("publish");
	expect(fetchSpy).not.toHaveBeenCalled();
	expect(editor.getState()).toMatchObject({
		showIssues: true,
		status: { type: "error", error: { code: "invalid-fields" } },
	});
	expect([...editor.getState().issues.keys()]).toEqual(["name"]);

	await editor.run("save");
	expect(editor.getState().status).toMatchObject({
		type: "done",
		result: { action: "save", isIncomplete: true },
	});
});

test("merges changes of others, and keeps what was entered while saving", async () => {
	fetchSpy.mockResolvedValue(
		Response.json({
			revision: "b",
			merged: {
				data: { name: "Jane Doe", role: "Editor" },
				publishedData: jane,
				review: requestedReview,
			},
		}),
	);

	const editor = edit();
	const saved = editor.run("save");
	editor.setValue(["role"], "Author");
	await saved;

	expect(editor.getState()).toMatchObject({
		data: { name: "Jane Doe", role: "Author" },
		version: 1,
		isDirty: true,
		review: requestedReview,
		status: { type: "done", result: { isMerged: true } },
	});
});

test("saves changes before requesting a review, unless they were merged with others", async () => {
	const editor = edit({ canPublish: false });
	editor.setValue(["role"], "Author");

	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "b" }));
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "c", review: requestedReview }));
	await editor.run("review");

	expect(getRequest(0).url).toEndWith("/draft");
	expect(getRequest(1)).toMatchObject({ method: "POST", body: { revision: "b" } });
	expect(getRequest(1).url).toEndWith("/review");
	expect(editor.getState()).toMatchObject({ review: requestedReview, isDirty: false });

	const merged = edit({ canPublish: false });
	merged.setValue(["role"], "Author");

	fetchSpy.mockClear();
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "b", merged: { data: jane } }));
	await merged.run("review");

	expect(fetchSpy).toHaveBeenCalledTimes(1);
	expect(merged.getState().status).toEqual({
		type: "error",
		error: { code: "merged-before-review" },
	});
});

test("approves drafts, until they are changed, and requests changes", async () => {
	const approved = {
		...requestedReview,
		status: "approved",
		decidedBy: "Ed",
		decidedAt: "2026-10-19T13:00:00.000Z",
	} as const;
	const editor = edit({ hasDraft: true, review: requestedReview });

	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "b", review: approved }));
	await editor.run("approve");
	expect(getRequest(0)).toMatchObject({ method: "POST", body: { revision: "a" } });
	expect(getRequest(0).url).toEndWith("/review/approve");
	expect(editor.getState().review).toEqual(approved);

	/** Nothing changed. */
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "c" }));
	await editor.run("save");
	expect(editor.getState().review).toEqual(approved);

	editor.setValue(["role"], "Author");
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "d" }));
	await editor.run("save");
	expect(editor.getState().review).toEqual(requestedReview);

	const sentBack = { ...approved, status: "changes-requested", note: "Add a link." } as const;
	/** Unsaved changes stay. */
	editor.setValue(["role"], "Editor");
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "e", review: sentBack }));
	await editor.run("request-changes", { note: "Add a link." });
	expect(getRequest(3).url).toEndWith("/review/request-changes");
	expect(getRequest(3).body).toEqual({ revision: "d", note: "Add a link." });
	expect(editor.getState()).toMatchObject({ review: sentBack, isDirty: true });
});

test("restores an earlier version as unsaved changes", () => {
	const editor = edit({ hasHistory: true });
	const version = { name: "Janet", role: "Author" };
	const { version: key, data } = editor.getState();

	expect(editor.getState()).toMatchObject({ hasHistory: true, isDirty: false });
	expect(editor.getRestoreChanges(version).map(({ path }) => path)).toContain("name");
	expect(editor.getState().data).toBe(data);

	editor.restore(version);
	expect(editor.getState()).toMatchObject({ data: version, isDirty: true });
	/** Rich text editors keep their own state. */
	expect(editor.getState().version).not.toBe(key);
	expect(editor.getRestoreChanges(version)).toEqual([]);
	expect(fetchSpy).not.toHaveBeenCalled();
});

test("compares with the published version, including unsaved changes", async () => {
	const editor = edit({ hasDraft: true, initialData: { name: "Jane Doe", role: "Editor" } });
	const getPaths = () => editor.getChanges().map(({ path }) => path);

	expect(getPaths()).toEqual(["name"]);
	editor.setValue(["role"], "Author");
	expect(getPaths()).toEqual(["name", "role"]);

	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "b", hasDraft: false }));
	await editor.run("publish");
	expect(getPaths()).toEqual([]);
});

test("follows the deployment of what was published, unless the site has none", async () => {
	const response = { revision: "draft", hasDraft: true, publishedRevision: "b" };

	fetchSpy.mockResolvedValueOnce(Response.json(response));
	const withoutDeployments = edit();
	await withoutDeployments.run("publish");
	expect(withoutDeployments.getState().deployment).toBeUndefined();
	expect(storage.size).toBe(0);

	fetchSpy.mockResolvedValueOnce(Response.json(response));
	const editor = edit({ hasDeployments: true });
	expect(editor.getState().deployment).toBeUndefined();
	await editor.run("publish");
	expect(editor.getState().deployment).toBe("pending");
	/** The published revision, not the one of the draft. */
	expect(JSON.parse(storage.get("cms:deployment")!)).toMatchObject({
		entry: "collections/people/jane",
		revision: "b",
	});
});

test("publishes when the deployment cannot be stored", async () => {
	const setItem = spyOn(window.sessionStorage, "setItem").mockImplementation(() => {
		throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
	});

	try {
		const response = { revision: "draft", hasDraft: false, publishedRevision: "b" };
		fetchSpy.mockResolvedValueOnce(Response.json(response));
		const editor = edit({ hasDeployments: true });
		await editor.run("publish");

		expect(editor.getState().status).toMatchObject({ type: "done" });
		expect(editor.getState().deployment).toBe("pending");
	} finally {
		setItem.mockRestore();
	}
});

test("shows issues and errors of the server, and when it cannot be reached", async () => {
	const editor = edit();

	fetchSpy.mockResolvedValueOnce(
		Response.json(
			{ code: "invalid-entry", issues: [{ path: "role", reason: { code: "required" } }] },
			{ status: 422 },
		),
	);
	await editor.run("publish");
	expect([...editor.getState().issues.keys()]).toEqual(["role"]);
	expect(editor.getState().status).toMatchObject({ error: { code: "invalid-entry" } });

	fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));
	await editor.run("publish");
	expect(editor.getState().issues.size).toBe(0);
	expect(editor.getState().status).toEqual({ type: "error", error: { code: "network" } });
});

test("derives the id of new entries from the title, and opens them once saved", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b" }));

	const editor = edit({
		target: { kind: "collection", collection: "people" },
		initialData: { name: "", role: "" },
		isPublished: false,
		publishedData: undefined,
	});
	expect(editor.getState()).toMatchObject({ id: "", title: undefined, isNew: true });

	await editor.run("save");
	expect(editor.getState().status).toEqual({ type: "error", error: { code: "missing-id" } });

	editor.setValue(["name"], "Jane Doe");
	expect(editor.getState()).toMatchObject({ id: "jane-doe", title: "Jane Doe" });

	editor.setId("jane");
	expect(editor.getState().id).toBe("jane");
	editor.setId(undefined);
	expect(editor.getState().id).toBe("jane-doe");

	await editor.run("save");
	expect(getRequest().body).toMatchObject({ isNew: true });
	expect(navigation).toEqual(["/admin/collections/people/entries/jane-doe"]);
	expect(editor.getState().isDirty).toBe(false);
});

test("requests a review of a new entry again, with the draft it created", async () => {
	const editor = edit({
		target: { kind: "collection", collection: "people" },
		initialData: { name: "", role: "" },
		canPublish: false,
		isPublished: false,
		publishedData: undefined,
	});
	editor.setValue(["name"], "Jane");
	editor.setValue(["role"], "Editor");

	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "b" }));
	fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));
	await editor.run("review");
	expect(getRequest().body).toMatchObject({ isNew: true });
	expect(editor.getState().status).toMatchObject({ type: "error" });

	/** The entry exists now. */
	fetchSpy.mockClear();
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "c" }));
	fetchSpy.mockRejectedValueOnce(new TypeError("Failed to fetch"));
	editor.setValue(["role"], "Author");
	await editor.run("review");
	expect(getRequest().body).toEqual({ data: { name: "Jane", role: "Author" }, revision: "b" });

	/** But not with another id. */
	fetchSpy.mockClear();
	fetchSpy.mockResolvedValueOnce(Response.json({ revision: "e" }));
	editor.setId("john");
	await editor.run("save");
	expect(getRequest().body).toMatchObject({ isNew: true });
});

test("deletes published entries, and discards drafts of others", async () => {
	fetchSpy.mockResolvedValueOnce(Response.json({}));
	fetchSpy.mockResolvedValueOnce(Response.json({}));

	await edit().run("delete");
	expect(getRequest().url).toBe("/api/cms/collections/people/entries/jane");

	await edit({ isPublished: false, hasDraft: true }).run("delete");
	expect(getRequest(1).url).toBe("/api/cms/collections/people/entries/jane/draft");

	expect(navigation).toEqual(["/admin/collections/people", "/admin/collections/people"]);
	expect(edit({ canPublish: false }).getState().canDelete).toBe(false);
	expect(edit({ canPublish: false, isPublished: false }).getState().canDelete).toBe(true);
});

test("edits one language, and keeps it in the url", () => {
	openPage("/admin/collections/news/entries/hello?locale=de");

	const editor = editNews();
	expect(editor.getState()).toMatchObject({
		locale: "de",
		entryLocales: ["en", "de"],
		siteUrl: "/de/news/hello",
		backUrl: "/admin/collections/news?locale=de",
	});

	editor.compareWith("en");
	expect(editor.getState().compareLocale).toBe("en");
	expect(editNews().getState().compareLocale).toBe("en");

	editor.selectLocale("en");
	expect(window.location.search).toBe("?locale=en");
	/** Not next to itself. */
	expect(editor.getState().compareLocale).toBeUndefined();

	editor.removeTranslation();
	expect(editor.getState().entryLocales).toEqual(["de"]);
	editor.addTranslation("de");
	expect(editor.getState().getValue(["translations", "en", "title"])).toBe("Hallo");

	editor.setValue(["translations", "de", "title"], "Servus");
	editor.copyField(["translations", "en", "title"], ["translations", "de", "title"]);
	expect(editor.getState().getValue(["translations", "en", "title"])).toBe("Servus");
	expect(editor.getState().copies).toEqual({ "translations.en.title": 1 });
});

test("starts new entries in the requested language", () => {
	openPage("/admin/collections/news/new?locale=de");

	const editor = editNews({
		target: { kind: "collection", collection: "news" },
		initialData: { date: "", translations: { en: { title: "" } } },
		isPublished: false,
		publishedData: undefined,
	});

	expect(editor.getState()).toMatchObject({ locale: "de", entryLocales: ["de"], isDirty: false });
});

test("shows the language with an issue, and publishes the others without it", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b", hasDraft: true }));

	const editor = editNews();
	editor.setValue(["translations", "en", "title"], "Hi");
	editor.setValue(["translations", "de", "title"], "");
	expect(editor.getState()).toMatchObject({ locale: "en", canPublishLocale: true });

	await editor.run("publish");
	expect(fetchSpy).not.toHaveBeenCalled();
	expect(editor.getState()).toMatchObject({
		locale: "de",
		status: { error: { code: "invalid-fields", publishableLocale: "en" } },
	});

	editor.selectLocale("en");
	editor.setValue(["date"], "2027");
	expect(editor.getSharedChanges()).toEqual({ sharedChanges: ["Date"], hasNewSections: false });

	await editor.run("publish-locale");
	expect(getRequest().body).toMatchObject({ locale: "en" });
	expect(editor.getState()).toMatchObject({
		hasDraft: true,
		status: { type: "done", result: { action: "publish-locale", locale: "en" } },
	});
	expect(editor.getSharedChanges().sharedChanges).toEqual([]);
});

test("warns before changes are lost, and saves with the keyboard, while connected", async () => {
	fetchSpy.mockResolvedValue(Response.json({ revision: "b" }));

	const editor = edit();
	const disconnect = editor.connect();
	let prevented = 0;
	const event = {
		ctrlKey: true,
		key: "s",
		preventDefault() {
			prevented += 1;
		},
	};

	listeners.get("beforeunload")!(event);
	expect(prevented).toBe(0);

	editor.setValue(["role"], "Author");
	listeners.get("beforeunload")!(event);
	expect(prevented).toBe(1);

	listeners.get("keydown")!(event);
	expect(prevented).toBe(2);
	expect(fetchSpy).toHaveBeenCalledTimes(1);

	disconnect();
	expect(listeners.size).toBe(0);
});

test("adds uploaded files to the options, unless they are there already", () => {
	const existing = { id: "map", label: "map.png" };
	const uploaded = { id: "photo", label: "photo.png" };
	const editor = editNews({ referenceOptions: { media: [existing] } });

	editor.addMedia(uploaded);
	editor.addMedia(existing);

	expect(editor.getState().referenceOptions.media).toEqual([uploaded, existing]);
});

test("edits singletons", () => {
	const editor = edit({
		target: { kind: "singleton", singleton: "home" },
		initialData: { title: "Welcome" },
		publishedData: { title: "Welcome" },
	});

	expect(editor.getState()).toMatchObject({ title: "Home", canDelete: false, backUrl: "/admin" });
});

test("finds what an earlier version uses, but does not exist anymore", () => {
	const reference = (collectionName: string) =>
		fields.array(fields.reference({ label: "Person", collection: collectionName }), {
			label: "People",
		});
	const editor = createEntryEditorStore({
		config: defineConfig({
			collections: {
				people: config.collections.people,
				posts: collection({
					label: "Posts",
					path: "content/posts",
					slug: { from: "title" },
					fields: {
						title: fields.text({ label: "Title" }),
						authors: reference("people"),
						content: fields.richText({
							label: "Content",
							marks: ["link"],
							linkCollections: ["people"],
						}),
					},
				}),
			},
		}),
		target: { kind: "collection", collection: "posts", id: "a" },
		revision: "a",
		initialData: { title: "A", authors: [], content: { type: "doc", content: [] } },
		hasDraft: false,
		isPublished: true,
		publishedData: undefined,
		referenceOptions: { people: [{ id: "jane", label: "Jane" }] },
		canPublish: true,
	});
	const link = { type: "link", attrs: { href: "entry:people/max" } };

	expect(
		editor.getMissingReferences({
			title: "A",
			authors: ["jane", "joe", "joe"],
			content: {
				type: "doc",
				content: [{ type: "paragraph", content: [{ type: "text", text: "Max", marks: [link] }] }],
			},
		}),
	).toEqual([
		{ collection: "people", id: "joe" },
		{ collection: "people", id: "max" },
	]);
	expect(editor.getMissingReferences(undefined)).toEqual([]);
});

test("tells what is left to do in an incomplete draft, and why there is no preview", () => {
	const incomplete = { ...jane, name: "" };
	const editor = edit({ hasDraft: true, initialData: incomplete });

	expect(editor.getState()).toMatchObject({
		isIncomplete: true,
		isPreviewIncomplete: true,
		previewUrl: undefined,
		issueFields: [{ path: "name", labels: ["Name"] }],
	});

	/** Only what was saved can be previewed. */
	editor.setValue(["name"], "Jane");
	expect(editor.getState()).toMatchObject({ isIncomplete: true, issueFields: [] });

	expect(edit({ initialData: incomplete }).getState().isIncomplete).toBe(false);
	expect(edit({ hasDraft: true }).getState()).toMatchObject({
		isIncomplete: false,
		isPreviewIncomplete: false,
	});
});

test("new entries start with the default values of the fields", () => {
	const editor = edit({
		target: { kind: "collection", collection: "news" },
		initialData: undefined,
		isPublished: false,
		publishedData: undefined,
	});

	expect(editor.getState().data).toEqual(config.collections.news.defaultValue());
	expect(editor.getState().isDirty).toBe(false);
});
