---
"@acdh-oeaw/cms": minor
---

add a `branch` option to `createGitHubStorage()`. storages have a `publishedRef`, which replaces the export of the same name, `recordPush()` replaces `setRevision()` of the github storage, and usages have a `target` instead of a `href`, see `getEntryUrl()`
