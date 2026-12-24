/** Everything an app's config module needs. Safe to import in the browser, see the `config` option of the integration. */

export { createMediaCollection } from "../media/collection.ts";
export type { Field, Fields } from "./fields.ts";
export * from "./index.ts";
export { type NumberedBlock, numberBlocks } from "./number-blocks.ts";
export { type EntryReference, collectReferences } from "./references.ts";
export { hasRichTextContent, isSafeHref, isTextNode } from "./rich-text.ts";
