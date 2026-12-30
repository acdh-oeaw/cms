---
"@acdh-oeaw/cms": minor
---

breaking: the packages which only the admin ui in react needs are optional peer dependencies, so that other apps do not install them. sites with next.js or astro have to add them: `bun add @tiptap/react lucide-react react-aria-components`
