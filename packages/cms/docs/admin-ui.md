# Admin pages of your own

Apps can add pages below `/admin`, e.g. for statistics. Add them to the `navigation` option, and use the layout of the
admin UI, see [Astro](astro.md#customising-the-admin-ui), and [Next.js](next.md#customising-the-admin-ui).

To make them look like the rest of the admin UI, use its components, and its design tokens for everything else.

## Components

```tsx
import { Badge, LinkButton, PageHeader, Table } from "@acdh-oeaw/cms/admin/components";
```

| Component                                         | For                                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `PageHeader`                                      | the title of the page, with a `description`, and links or buttons as children                            |
| `PageLoader`                                      | shown while the page loads, as the `fallback` of a `<Suspense>`                                          |
| `Heading`                                         | headings of sections, with a `level`                                                                     |
| `Text`, `TextLink`                                | paragraphs, and links in them                                                                            |
| `Card`, `CardHeader`, `CardContent`, `CardFooter` | boxes. Content goes into `CardContent`, since `Card` has no horizontal padding                           |
| `Table`                                           | tables, whose cells can be text, links, or badges. `align: "end"` for columns with numbers               |
| `StatsTable`                                      | tables of numbers                                                                                        |
| `Badge`                                           | a status, with an `intent`: `primary`, `secondary`, `success`, `info`, `warning`, `danger`, or `outline` |
| `Note`                                            | messages, with an `intent`: `default`, `info`, `success`, `warning`, or `danger`                         |
| `Button`, `LinkButton`                            | with an `intent`: `primary`, `secondary`, `outline`, `plain`, or `danger`, and a `size`: `sm`, or `md`   |

- `Button` needs JavaScript for `onPress`: use it in an island in Astro, and in a client component in Next.js.
- The other components also work when they are only rendered on the server.

## Styles

For layouts, write CSS, e.g. a CSS module. **Do not use the Tailwind classes of the admin UI**: its stylesheet only has the
ones it needs itself, which change between versions.

```css
.grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
	gap: 1rem;
}

.panel {
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background-color: var(--card);
	color: var(--card-fg);
}
```

These custom properties are available on all admin pages, and follow `--palette-primary`, if the app sets it:

| Custom properties                                             | For                                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `--bg`, `--fg`                                                | the page, and its text                                                 |
| `--card`, `--card-fg`                                         | boxes                                                                  |
| `--muted`, `--muted-fg`                                       | subtle backgrounds, and secondary text                                 |
| `--border`, `--input`, `--ring`                               | borders, borders of form fields, and focus outlines                    |
| `--primary`, `--success`, `--warning`, `--danger`, `--info`   | strong backgrounds, with text in e.g. `--primary-fg`                   |
| `--primary-subtle`, `--success-subtle`, … and `--…-subtle-fg` | tinted backgrounds, and coloured text, which is also readable on white |
| `--radius`                                                    | rounded corners of boxes                                               |

Other custom properties, and the names of classes, are internal.

## Access

The proxy, or middleware, only lets signed-in users see pages below `/admin`. In Next.js, also check the session in the
page itself, with `getSession(cms)`. Do this in a component below `<Suspense>`, since Next.js reports pages which wait for
the session, or other data, without one. API routes for such a page are not protected, see
[the rules](../agents.md#rules).
