---
"@acdh-oeaw/cms": minor
---

check the session when drafts are read in next.js, and not only in the proxy. **breaking:** `createGetContent()` needs a function which reads and caches published content as its second argument, see `readContent()` and the setup in the docs. remove `"use cache"` from functions which call `getContent()`, or render `CmsImage`: these fail in previews otherwise. pages are still prerendered. reads of published content are cached one by one, so they can be from different revisions while something is published, use `cms.createReader()` where they have to match.
