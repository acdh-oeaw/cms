# Admin UI components

These components started as copies of [Intent UI](https://intentui.com) components, taken from its registry
(`https://intentui.com/r/<name>.json`) on 2026-10-12. They are not kept in sync with upstream: they are our own code, and
follow the project's conventions.

Changes made when copying them:

- imports use relative paths with file extensions
- icons come from `lucide-react` instead of `@heroicons/react`
- `twMerge` based on `tailwind-merge` replaces the `cn` package
- all classes start with `cms:`, and `twMerge` and `tv` are imported from `class-names.ts`, which knows this prefix. In
  class names, custom properties of the theme have it too, e.g. `var(--cms-color-fg)`
- formatted with oxfmt, and linted with oxlint like the rest of the project - e.g. explicit return types, explicit
  conditionals, and logical instead of physical Tailwind classes
- broken class names in upstream fixed, e.g. truncated arbitrary values in `tree.tsx` and `keyboard.tsx`
- `Sidebar` passes its props to its outer element only, rather than to its inner container too, which duplicated
  e.g. landmark roles and IDs; labelled `SidebarSection`s are groups named by their label, rather than having a
  `<header>`, which is a banner landmark outside of e.g. an article
- `Card` only adapts to tables outside of rich text fields
- CSS that registry items ship besides their components - only `sheet` has any - is in `src/admin/styles/admin.css`

To use an improvement from upstream, port it by hand rather than copying the upstream file over ours. A component that
is not here yet can be copied from the registry in the same way; colour tokens are defined in `src/admin/styles/admin.css`.
