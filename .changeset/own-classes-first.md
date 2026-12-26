---
"@acdh-oeaw/cms": minor
---

breaking: prefix all tailwind classes of the admin ui with `cms:`, and add `@acdh-oeaw/cms/admin/theme.css`, so that apps can use
tailwind on admin pages of their own. apps which used classes of the admin ui need to add a stylesheet for them, see
`docs/admin-ui.md`
