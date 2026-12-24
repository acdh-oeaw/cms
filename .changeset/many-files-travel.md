---
"@acdh-oeaw/cms": minor
---

read entries from github in batches of up to 100, instead of one request per entry, which could exceed github's rate
limits on sites with many entries. at most 20 requests are sent at a time, see `maxConcurrentRequests` of
`createGitHubClient()`
