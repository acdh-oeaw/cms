---
"@acdh-oeaw/cms": minor
---

breaking: `createCms()` builds the search index itself. instead of passing the result of `createSearchIndex()`, which was
removed, pass `search: { backend, loadDocuments }`, and search with `cms.search()`. `loadDocuments()` gets a reader for
the revision the index is built from, and `getRevision()` is not needed anymore
