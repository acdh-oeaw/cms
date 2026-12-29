---
"@acdh-oeaw/cms": minor
---

use `@acdh-oeaw/typesense-lib` for the search with typesense, which is tested with typesense 30. searches are retried when the server is not available, and an existing index is kept. the index is built again once after updating. breaking: the api key also needs to list collections, `TypesenseError` is not exported anymore, handle the errors of `@acdh-oeaw/typesense-lib` instead, and a `fetch` of your own is also called with strings
