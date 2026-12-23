import { cacheTag } from "next/cache.js";
import { draftMode } from "next/headers.js";

import type { Cms } from "../cms.ts";
import type { Reader } from "../reader.ts";
import type { Config } from "../schema/config.ts";

/** More are ignored by next.js, per call. */
const maxTags = 128;

/**
 * Creates the function which components read content with. Call it in a function or component with `"use cache"`, which is
 * then tagged with everything it reads, and invalidated when that changes. Each call reads from a single revision.
 *
 * In draft mode, it returns drafts instead - next.js does not cache anything then. For content which should not be cached,
 * and in `generateStaticParams()`, use `cms.createReader()`.
 */
export function createGetContent<TConfig extends Config>(
	cms: Pick<Cms<TConfig>, "createPreviewReader" | "createReader" | "drafts">,
): () => Promise<Reader<TConfig>> {
	return async function getContent() {
		const { isEnabled } = await draftMode();

		if (isEnabled) {
			return cms.createPreviewReader(await cms.drafts.list());
		}

		return cms.createReader({
			onRead(tags) {
				for (let index = 0; index < tags.length; index += maxTags) {
					cacheTag(...tags.slice(index, index + maxTags));
				}
			},
		});
	};
}
