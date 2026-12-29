---
"@acdh-oeaw/cms": patch
---

new entries no longer replace an entry which already has the same id, e.g. because of the same title. saving, or publishing, them fails instead

admin uis of your own, which create entries with `createEntryClient()`, or `cms.drafts`, have to pass `isNew` for this. the editor does so already
