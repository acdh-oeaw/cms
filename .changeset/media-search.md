---
"@acdh-oeaw/cms": minor
---

add a search to the media library, and an optional `label` to media entries, which is shown in the admin ui instead of the file name. files are found by label, file name, alternative text, caption, and credit, also when choosing an image. if you have a page of your own with `MediaGrid` in astro, add `client:load` for the search
