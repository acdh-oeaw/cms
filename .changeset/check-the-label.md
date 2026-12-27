---
"@acdh-oeaw/cms": minor
---

security: refuse changes to `readOnly()` fields in the api, except for the role `system`, bind uploads to what was announced, and only accept safe schemes in `url` fields, which accept paths too with `allowRelative`. github users are checked by id, and `createAllowlistAuthorizer()` accepts ids too. to complete an upload, pass its `token` to `cms.getMedia().complete()`
