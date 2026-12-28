---
"@acdh-oeaw/cms": patch
---

`withCms()` no longer calls getters in `compiler.define`, so that values which are only read when bundling, e.g. validated environment variables, are not needed for `next typegen`
