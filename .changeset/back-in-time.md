---
"@acdh-oeaw/cms": minor
---

list the published versions of an entry, compare them, and restore one in the editor. this needs a storage with a history, like github storage: storages of your own can implement the optional `listVersions()`. for admin uis of your own, there are `useEntryHistory()`, and `createEntryHistoryStore()`, and the editor has `hasHistory`, `getRestoreChanges()`, `getMissingReferences()`, and `restore()`. reference fields say so if the selected entry is missing. if you create the props of the editor yourself, set `hasHistory`
