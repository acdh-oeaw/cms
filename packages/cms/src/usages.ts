import type { Drafts } from "./drafts.ts";
import type { Config } from "./schema/config.ts";
import { type Fields, isReferenceField } from "./schema/fields.ts";
import { forEachField } from "./schema/index.ts";
import { collectReferences } from "./schema/references.ts";
import type { RichTextField } from "./schema/rich-text.ts";
import { type ContentStorage, resolvePublished } from "./storage/types.ts";
import { type EntryTarget, getTargetKey } from "./target.ts";

export interface EntryUsage {
	target: EntryTarget;
	/** Where in the entry the other one is used, e.g. `image`, or `content<figure>[0].image`. */
	path: string;
	/** Used in the draft of the entry, rather than in its published version. */
	isDraft: boolean;
}

/** Whether there are fields which can reference, or link to, entries of the collection. */
function canReference(fields: Fields, collection: string): boolean {
	let result = false;

	forEachField(fields, (field) => {
		result ||=
			(isReferenceField(field) && field.collection === collection) ||
			(field.kind === "richText" && (field as RichTextField).linkCollections.includes(collection));
	});

	return result;
}

/**
 * Entries which reference, or link to, an entry, in their published version or a draft. Reads all entries of the
 * collections which can do so.
 */
export async function findUsages(
	params: { config: Config; storage: ContentStorage; drafts: Drafts },
	entry: { collection: string; id: string },
): Promise<Array<EntryUsage>> {
	const { config, storage, drafts } = params;
	const { collection, id } = entry;

	const [revision, draftList] = await Promise.all([
		resolvePublished(storage),
		/** Files, and entries, are deleted if nothing uses them. */
		drafts.list({ isFresh: true }),
	]);
	const usages: Array<EntryUsage> = [];

	const check = async (target: EntryTarget, fields: Fields, path: string): Promise<void> => {
		const draft = draftList.find((item) => getTargetKey(item.target) === getTargetKey(target));
		const versions = [
			{ isDraft: false, data: await storage.read(revision, path) },
			...(draft != null ? [{ isDraft: true, data: await storage.read(draft.revision, path) }] : []),
		];

		for (const { isDraft, data } of versions) {
			for (const reference of collectReferences(fields, data)) {
				if (reference.collection === collection && reference.id === id) {
					usages.push({ target, path: reference.path, isDraft });
				}
			}
		}
	};

	const checks: Array<Promise<void>> = [];

	const collections = Object.entries(config.collections).filter(([, item]) => {
		return canReference(item.storedFields, collection);
	});
	const ids = await Promise.all(collections.map(([, item]) => storage.list(revision, item.path)));

	collections.forEach(([name, item], index) => {
		const entryIds = new Set(ids[index]);

		for (const draft of draftList) {
			if (draft.target.kind === "collection" && draft.target.collection === name) {
				entryIds.add(draft.target.id);
			}
		}

		for (const entryId of entryIds) {
			/** An entry which links to itself does not keep itself in use. */
			if (name === collection && entryId === id) {
				continue;
			}

			checks.push(
				check(
					{ kind: "collection", collection: name, id: entryId },
					item.storedFields,
					`${item.path}/${entryId}`,
				),
			);
		}
	});

	for (const [name, item] of Object.entries(config.singletons)) {
		if (canReference(item.storedFields, collection)) {
			checks.push(check({ kind: "singleton", singleton: name }, item.storedFields, item.path));
		}
	}

	await Promise.all(checks);

	return usages;
}
