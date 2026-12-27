import { expect, test } from "bun:test";

import { describeUsages } from "../src/summaries.ts";
import { createAllowlistAuthorizer } from "../src/auth/authorizers.ts";
import { createDevelopmentAuthProvider } from "../src/auth/providers/development.ts";
import { createCms } from "../src/cms.ts";
import {
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	singleton,
} from "../src/schema/public.ts";
import { findUsages } from "../src/usages.ts";
import { createMemoryStorage } from "./memory-storage.ts";

const title = fields.text({ label: "Title" });

const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		people: collection({
			label: "People",
			path: "content/people",
			slug: { from: "name" },
			fields: { name: fields.text({ label: "Name" }) },
		}),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title,
				authors: fields.array(fields.reference({ label: "Author", collection: "people" }), {
					label: "Authors",
				}),
				content: fields.richText({ label: "Content", marks: ["link"], linkCollections: ["news"] }),
			},
			preview: ({ id }) => `/news/${id}`,
		}),
	},
	singletons: {
		home: singleton({
			label: "Home",
			path: "content/home",
			fields: { featured: fields.reference({ label: "Featured", collection: "news" }) },
		}),
	},
});

const author = { name: "Ed", email: "ed@example.org" };
const actor = { role: "editor", identity: author } as const;

function news(title: string, options: { authors?: Array<string>; links?: Array<string> } = {}) {
	const { authors = [], links = [] } = options;

	return {
		title,
		authors,
		content: {
			type: "doc",
			content: [
				{
					type: "paragraph",
					content: links.map((id) => {
						return {
							type: "text",
							text: "x",
							marks: [{ type: "link", attrs: { href: `entry:news/${id}` } }],
						};
					}),
				},
			],
		},
	};
}

async function setup() {
	const cms = createCms({
		config,
		baseUrl: "http://localhost",
		storage: createMemoryStorage(),
		auth: {
			provider: createDevelopmentAuthProvider(),
			authorizer: createAllowlistAuthorizer({ editors: ["ed"] }),
			secret: "s".repeat(32),
		},
	});

	async function write(
		action: "publish" | "save",
		target: Parameters<typeof cms.drafts.load>[0],
		data: unknown,
	): Promise<void> {
		const { published, draft } = await cms.drafts.load(target);
		const revision = draft?.revision ?? published.revision;
		const result = await cms.drafts[action]({ target, data, revision, actor });

		expect(result.isOk()).toBe(true);
	}

	const entry = (id: string) => {
		return { kind: "collection", collection: "news", id } as const;
	};

	await write(
		"publish",
		{ kind: "collection", collection: "people", id: "jane" },
		{ name: "Jane" },
	);
	await write("publish", entry("a"), news("A", { authors: ["jane"], links: ["a"] }));
	await write("publish", entry("b"), news("B", { links: ["a", "a"] }));
	await write("save", entry("b"), news("B, changed", { links: ["a"] }));
	await write("save", entry("c"), news("C", { links: ["a", "b"] }));
	await write("publish", { kind: "singleton", singleton: "home" }, { featured: "a" });

	return cms;
}

test("finds references and links to an entry, but not from itself", async () => {
	const cms = await setup();
	const usages = await findUsages(cms, { collection: "news", id: "a" });

	expect(usages).toHaveLength(5);
	expect(usages).toContainEqual({
		target: { kind: "collection", collection: "news", id: "c" },
		path: "content<link>[0]",
		isDraft: true,
	});
	expect(await findUsages(cms, { collection: "news", id: "c" })).toEqual([]);
	expect(await findUsages(cms, { collection: "people", id: "jane" })).toEqual([
		{
			target: { kind: "collection", collection: "news", id: "a" },
			path: "authors[0]",
			isDraft: false,
		},
	]);
});

test("lists every entry once", async () => {
	const cms = await setup();
	const usages = await findUsages(cms, { collection: "news", id: "a" });

	expect(await describeUsages(cms, usages)).toEqual([
		{ label: "Home", target: { kind: "singleton", singleton: "home" }, isDraft: false },
		{
			label: "News: B",
			target: { kind: "collection", collection: "news", id: "b" },
			isDraft: false,
		},
		{
			label: "News: C",
			target: { kind: "collection", collection: "news", id: "c" },
			isDraft: true,
		},
	]);
});
