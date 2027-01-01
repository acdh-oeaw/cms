---
"@acdh-oeaw/cms": patch
---

include the full size of images in the `srcset` when their width is between two of the configured ones, infer the type of `validation` for `fields.blocks()`, and do not use astro's cache on sites without one, which logged a warning
