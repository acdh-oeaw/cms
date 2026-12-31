---
"@acdh-oeaw/cms": minor
---

send fewer requests to github: the content is not downloaded again after saving or publishing, the list of drafts is reused for `refTtl`, and the dashboard does not read all entries to count them. with several server instances, drafts saved on another one are listed, and previewed, after up to 10 seconds. custom storages which cache `listRefs()` need to support its new `isFresh` option
