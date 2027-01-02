---
"@acdh-oeaw/cms": minor
---

add `defaultValue` to all simple fields, as a value or a function, and `"today"` for dates. **breaking:** `optional()` keeps the default value of a field, so remove it from optional `select` fields, where it is not required anymore, to start without a selection. `loadNewEntry()`, and the loader for singletons without content, do not return `initialData` anymore, since the editor creates the default values in the browser: custom editors which read it need to call `defaultValue()` of the collection, or singleton
