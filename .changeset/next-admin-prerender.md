---
"@acdh-oeaw/cms": patch
---

fix links to admin pages with `next/link`: next.js no longer starts requests to the content storage which never complete when it prerenders these pages, and the editor shows the latest version of an entry which was opened before
