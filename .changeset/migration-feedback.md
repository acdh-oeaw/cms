---
"@acdh-oeaw/cms": patch
---

include the full size of images in the `srcset` when their width is between two of the configured ones, accept e.g. `v.minLength(1)` as `validation` for `fields.blocks()`, export `BlocksValue` to annotate callbacks in it, and do not use astro's cache on sites without one, which logged a warning
