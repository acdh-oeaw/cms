---
"@acdh-oeaw/cms": minor
---

replace the form of custom blocks, and inline blocks, in rich text with react components of your own, with the option `blockEditors` of `createEntryEditor()` for next.js, and of the integration for astro. they are built with `useBlockForm()` from `@acdh-oeaw/cms/react`, and `<BlockField>` and `<BlockFields>` from `@acdh-oeaw/cms/admin/components/block-editor`. for admin uis of your own, `@acdh-oeaw/cms/editor` exports `createBlockForm()`, and media options have the `url`, `width`, and `height` of the original
