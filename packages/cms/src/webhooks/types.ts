import type { Logger } from "../logger.ts";
import type { Config } from "../schema/config.ts";

/**
 * Learns about content which was changed elsewhere, e.g. pushed to the content repository. Webhooks are passed to
 * `createCms()` by name, and served at `/api/webhooks/<name>`. That route is public, so a webhook must authenticate its
 * requests, e.g. by verifying a signature.
 */
export interface ContentWebhook {
	handle: (context: {
		request: Request;
		config: Config;
		/** Invalidates the cached pages with any of the given tags, see `getInvalidationTags()`. */
		invalidate: (tags: Array<string>) => Promise<void>;
		/** Must be called when content has changed, e.g. to rebuild the search index. */
		onChange: () => void;
		logger: Logger;
	}) => Promise<Response>;
}
