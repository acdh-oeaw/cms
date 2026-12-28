import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";

import * as v from "valibot";

import { checkContent } from "../src/check-content.ts";
import { run } from "../src/cli.ts";
import {
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	singleton,
} from "../src/schema/public.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const config = defineConfig({
	locales: { en: { label: "English" }, de: { label: "Deutsch" } },
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				authors: fields.array(fields.reference({ label: "Author", collection: "people" }), {
					label: "Authors",
				}),
				content: fields.richText({
					label: "Content",
					marks: ["link"],
					nodes: ["heading"],
					linkCollections: ["news"],
				}),
			},
			translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
			preview: ({ id }) => `/news/${id}`,
		}),
		people: collection({
			label: "People",
			path: "content/people",
			slug: { from: "name" },
			fields: { name: fields.text({ label: "Name" }) },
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

function createNews(changes: object = {}): object {
	return {
		authors: ["jane"],
		content: {
			type: "doc",
			content: [
				{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Heading" }] },
				{
					type: "paragraph",
					content: [
						{
							type: "text",
							text: "Link",
							marks: [{ type: "link", attrs: { href: "entry:news/hello" } }],
						},
					],
				},
			],
		},
		translations: { en: { title: "Hello" } },
		...changes,
	};
}

test("finds nothing in valid content, and skips singletons which are not published", async () => {
	const storage = createMemoryStorage({
		"content/news/hello": createNews(),
		"content/people/jane": { name: "Jane" },
	});

	expect(await checkContent({ config, storage })).toEqual({ entries: 2, issues: [] });
});

test("finds invalid content, missing entries, and fields which are not in the schema", async () => {
	const { issues, entries } = await checkContent({
		config,
		storage: createMemoryStorage({
			"content/news/hello": createNews({
				authors: ["joe"],
				translations: { en: { title: "" }, de: { title: "Hallo" } },
			}),
			"content/news/Not_An_Id": createNews({ authors: [] }),
			"content/people/jane": { name: "Jane", nickname: "J" },
			"content/home": { headline: "Welcome" },
		}),
	});

	expect(entries).toBe(4);
	expect(issues.map(({ file, target: _target, ...issue }) => [file, issue])).toEqual([
		[
			"content/news/hello/index.json",
			{
				level: "error",
				type: "invalid",
				path: "translations.en.title",
				reason: { code: "required" },
			},
		],
		[
			"content/news/hello/index.json",
			{
				level: "warning",
				type: "missing-entry",
				path: "authors[0]",
				collection: "people",
				id: "joe",
			},
		],
		[
			"content/news/Not_An_Id/index.json",
			{ level: "error", type: "invalid-id", reason: { code: "slug" } },
		],
		[
			"content/people/jane/index.json",
			{ level: "warning", type: "unknown-field", path: "nickname" },
		],
		[
			"content/home/index.json",
			{ level: "error", type: "invalid", path: "title", reason: { code: "required" } },
		],
	]);
});

test("does not take a storage which fails for invalid content", async () => {
	const storage = {
		...createMemoryStorage({ "content/people/jane": {} }),
		read: () => Promise.reject(new Error("Offline.")),
	};

	// oxlint-disable-next-line typescript/await-thenable
	await expect(checkContent({ config, storage })).rejects.toThrow("Offline.");
});

let root: string;

beforeEach(async () => {
	root = await mkdtemp(path.join(tmpdir(), "cms-check-"));
	await writeFile(
		path.join(root, "config.ts"),
		`import { collection, defineConfig, fields } from ${JSON.stringify(path.join(import.meta.dir, "../src/schema/public.ts"))};
export const config = defineConfig({
	collections: {
		people: collection({ label: "People", path: "content/people", slug: { from: "name" }, fields: { name: fields.text({ label: "Name" }) } }),
	},
});
`,
	);
});

afterEach(() => rm(root, { recursive: true }));

async function runCommand(...args: Array<string>): Promise<{ code: number; output: string }> {
	let output = "";
	const code = await run(
		["check-content", "--root", root, "--config", path.join(root, "config.ts"), ...args],
		(text) => {
			output += text;
		},
	);

	return { code, output };
}

async function writeEntry(id: string, content: string): Promise<void> {
	await mkdir(path.join(root, "content/people", id), { recursive: true });
	await writeFile(path.join(root, "content/people", id, "index.json"), content);
}

test("the command fails for errors, and only for warnings if asked to", async () => {
	expect(await runCommand()).toMatchObject({
		code: 2,
		output: expect.stringContaining("no content"),
	});

	await writeEntry("jane", '{ "name": "Jane" }');
	expect(await runCommand()).toEqual({
		code: 0,
		output: "Checked 1 entry: 0 errors, 0 warnings.\n",
	});

	await writeEntry("jane", '{ "name": "Jane", "old": 1 }');
	expect((await runCommand()).code).toBe(0);
	expect((await runCommand("--strict")).code).toBe(1);

	await writeEntry("joe", "{");
	const { code, output } = await runCommand();
	expect(code).toBe(1);
	expect(output).toContain("content/people/joe/index.json\n  error    Cannot be read.");
	expect(output).toContain("Checked 2 entries: 1 error, 1 warning.");
});

test("the command explains wrong arguments", async () => {
	expect(await runCommand("--unknown")).toMatchObject({ code: 2 });
	expect(await runCommand("--config", "missing.ts")).toMatchObject({ code: 2 });
	expect((await runCommand("other")).output).toContain("Usage:");
});
