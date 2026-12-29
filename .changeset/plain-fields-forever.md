---
"@acdh-oeaw/cms": minor
---

for admin uis of your own: `getEditorLanguages()` from `@acdh-oeaw/cms/editor` returns what to show in a menu to switch the language, `@acdh-oeaw/cms/admin/messages` exports the other texts of the editor, e.g. `getConfirmationMessage()`, `@acdh-oeaw/cms/admin/entry-list` exports `getEntryUrl()`, and `@acdh-oeaw/cms/schema` the types of all fields, and `hasTranslations()`. the example app for nuxt edits entries with simple fields in vue
