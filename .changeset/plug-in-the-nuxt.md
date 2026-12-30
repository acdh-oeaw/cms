---
"@acdh-oeaw/cms": minor
---

add a module for nuxt, `@acdh-oeaw/cms/nuxt`: it handles requests to the api, guards the admin ui, and previews, allows the sign-in for local development, and can keep rendered pages in memory until their content changes. the option `admin` adds the pages of the admin ui, which are made with vue, `@acdh-oeaw/cms/nuxt/admin-layout` has their layout for pages of the app itself, and `@acdh-oeaw/cms/nuxt/rich-text` renders rich text. nuxt has to use nitro 3
