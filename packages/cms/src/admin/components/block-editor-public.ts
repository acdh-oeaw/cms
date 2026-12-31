"use client";

/**
 * For editors of custom blocks, together with `useBlockForm()`. Not part of `@acdh-oeaw/cms/admin/components`, which also
 * works on the server, and would otherwise import the rich text editor.
 */

export type { BlockEditorComponents, BlockEditors } from "./block-editor.tsx";
export { BlockField, type BlockFieldProps, BlockFields } from "./block-fields.tsx";
