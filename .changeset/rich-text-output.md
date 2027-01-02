---
"@acdh-oeaw/cms": minor
---

render rich text with fewer elements: a link with partly formatted text is a single link, instead of several, and items of lists which only have one paragraph are rendered without `<p>`. styles for `li p` may need to be changed. in astro, there are no more spaces around formatted text with `compressHTML: true`

for custom renderers, there are `groupMarks()` and `getListItemContent()`
