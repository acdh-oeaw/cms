---
"@acdh-oeaw/cms": minor
---

replace the form of custom blocks, inline blocks, and sections with components of your own, and what is shown while it is closed, e.g. inline blocks in the text, with the option `blocks` of `createEntryEditor()` for next.js, or a module which exports `blocks`, for the option `components` of the integration for astro, and of `cms.admin` for nuxt. they are built with `useBlockForm()`, `<BlockField>`, and `<BlockFields>`, from `@acdh-oeaw/cms/react` and `@acdh-oeaw/cms/admin/components/block-editor`, or `@acdh-oeaw/cms/nuxt/block-editor` for vue. for admin uis of your own, `@acdh-oeaw/cms/editor` exports `createBlockForm()`, the editor for entries has `addMedia()`, and media options have the `url`, `width`, and `height` of the original
