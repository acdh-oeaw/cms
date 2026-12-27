---
"@acdh-oeaw/cms": minor
---

check the role where content is changed, and the session where admin pages are loaded: `cms.drafts` and `cms.getMedia()` expect an `actor`, e.g. the session, instead of an `author`
