/** Everything an app's config module needs. Safe to import in the browser, see the `config` option of the integration. */

export { createMediaCollection } from "../media/collection.ts";
export * from "./index.ts";
export { isSafeHref, isTextNode } from "./rich-text.ts";
