---
"@acdh-oeaw/cms": minor
---

add a `logger` option to `createCms()`, and log failures which were ignored before: failed rebuilds of the search index,
and rate limits of the content storage. adapters for other frameworks can pass a `logger` instead of `logError` in the
`RequestContext`
