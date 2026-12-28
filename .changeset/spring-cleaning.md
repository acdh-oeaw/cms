---
"@acdh-oeaw/cms": minor
---

add the command `acdh-cms check-content`, which checks all content files against the config, e.g. in ci after a change to the schema: for invalid entries, references to entries which do not exist, and values which are not in the schema. `checkContent()` does the same for any storage
