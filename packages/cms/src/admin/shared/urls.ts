import { mediaCollectionName } from "../../shared/media-collection.ts";
import type { EntryTarget } from "../../target.ts";

/** Where an entry, or a singleton, is edited. Safe to import in the browser. */
export function getEntryUrl(target: EntryTarget): string {
	if (target.kind === "singleton") {
		return `/admin/singletons/${target.singleton}`;
	}

	return target.collection === mediaCollectionName
		? `/admin/media/${target.id}`
		: `/admin/collections/${target.collection}/entries/${target.id}`;
}
