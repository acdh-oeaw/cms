import * as v from "valibot";

import { createLimiter } from "./concurrency.ts";
import type { AnyCollection, AnySingleton, Config } from "./schema/config.ts";
import { EntryIdSchema } from "./schema/fields.ts";
import { isRecord } from "./schema/is-record.ts";
import { type IssueReason, getIssueReason, issueReasonsLang } from "./schema/messages.ts";
import { collectReferences } from "./schema/references.ts";
import { type ContentStorage, resolvePublished } from "./storage/types.ts";
import type { EntryTarget } from "./target.ts";

/**
 * What is wrong with an entry. An `error` takes down the pages which read it, or hides it. With a `warning`, they work, but
 * something is missing, or will be.
 */
export type ContentIssue = {
	target: EntryTarget;
	/** The file, e.g. `content/news/my-post/index.json`. */
	file: string;
} & (
	| { level: "error"; type: "invalid"; path: string; reason: IssueReason }
	/** The name of the directory is not a valid id, so the entry is never found. */
	| { level: "error"; type: "invalid-id"; reason: IssueReason }
	/** E.g. not json. */
	| { level: "error"; type: "unreadable"; message: string }
	/** References, or links to, an entry which does not exist. Leaves it out. */
	| { level: "warning"; type: "missing-entry"; path: string; collection: string; id: string }
	/** Is not in the schema, e.g. since a field was renamed: ignored, and lost with the next edit. */
	| { level: "warning"; type: "unknown-field"; path: string }
);

export interface ContentCheck {
	/** How many entries, and singletons, there are. */
	entries: number;
	/** In the order of the config, and by id. */
	issues: Array<ContentIssue>;
}

/** Values which parsing has left out. */
function findUnknownFields(input: unknown, output: unknown, prefix = ""): Array<string> {
	if (Array.isArray(input) && Array.isArray(output)) {
		return input.flatMap((item, index) =>
			findUnknownFields(item, output[index], `${prefix}${String(index)}.`),
		);
	}

	if (!isRecord(input) || !isRecord(output)) {
		return [];
	}

	return Object.entries(input).flatMap(([key, value]) =>
		Object.hasOwn(output, key)
			? findUnknownFields(value, output[key], `${prefix}${key}.`)
			: [`${prefix}${key}`],
	);
}

/**
 * Checks all published content against the config, e.g. after a change to the schema: whether it is valid, and whether the
 * entries it refers to exist. Does not check drafts, which may be incomplete.
 */
export async function checkContent(params: {
	config: Config;
	storage: ContentStorage;
}): Promise<ContentCheck> {
	const { config, storage } = params;

	const revision = await resolvePublished(storage);
	const limit = createLimiter(50);

	const collections = await Promise.all(
		Object.entries(config.collections).map(async ([name, collection]) => {
			return { name, collection, ids: await storage.list(revision, collection.path) };
		}),
	);
	const existing = new Map(collections.map(({ name, ids }) => [name, new Set(ids)]));

	/** `undefined` if there is no such file, i.e. for singletons which are not published yet. */
	async function checkEntry(
		target: EntryTarget,
		descriptor: AnyCollection | AnySingleton,
		path: string,
	): Promise<Array<ContentIssue> | undefined> {
		const base = { target, file: `${path}/index.json` };
		const issues: Array<ContentIssue> = [];
		let data: unknown;

		if (target.kind === "collection") {
			const result = v.safeParse(EntryIdSchema, target.id, { lang: issueReasonsLang });

			for (const issue of result.issues ?? []) {
				issues.push({ ...base, level: "error", type: "invalid-id", reason: getIssueReason(issue) });
			}
		}

		try {
			data = await limit(() => storage.read(revision, path));
		} catch (error) {
			/** Anything else, e.g. a failed request, is not about the content. */
			if (!(error instanceof SyntaxError)) {
				throw error;
			}

			return [...issues, { ...base, level: "error", type: "unreadable", message: error.message }];
		}

		if (data === undefined) {
			return undefined;
		}

		const result = v.safeParse(descriptor.schema, data, { lang: issueReasonsLang });

		if (result.success) {
			for (const path of findUnknownFields(data, result.output)) {
				issues.push({ ...base, level: "warning", type: "unknown-field", path });
			}
		} else {
			for (const issue of result.issues) {
				issues.push({
					...base,
					level: "error",
					type: "invalid",
					path: v.getDotPath(issue) ?? "",
					reason: getIssueReason(issue),
				});
			}
		}

		for (const { collection, id, path } of collectReferences(descriptor.storedFields, data)) {
			if (existing.get(collection)?.has(id) !== true) {
				issues.push({ ...base, level: "warning", type: "missing-entry", path, collection, id });
			}
		}

		return issues;
	}

	const results = await Promise.all([
		...collections.flatMap(({ name, collection, ids }) =>
			ids.map((id) =>
				checkEntry(
					{ kind: "collection", collection: name, id },
					collection,
					`${collection.path}/${id}`,
				),
			),
		),
		...Object.entries(config.singletons).map(([name, singleton]) =>
			checkEntry({ kind: "singleton", singleton: name }, singleton, singleton.path),
		),
	]);
	const checked = results.filter((issues) => issues != null);

	return { entries: checked.length, issues: checked.flat() };
}
