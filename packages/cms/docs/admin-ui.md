# Admin pages of your own

Apps can add pages below `/admin`, e.g. for statistics. Add them to the `navigation` option, and use the layout of the
admin UI, see [Astro](astro.md#customising-the-admin-ui), and [Next.js](next.md#customising-the-admin-ui). The components below need React, for Nuxt see [admin UI](nuxt.md#admin-ui).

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

## Changing a default page

The default pages consist of public parts, so an app can replace one of them, and keep the others: a function from
`@acdh-oeaw/cms/admin/pages` loads the data, and a component from `@acdh-oeaw/cms/admin/views` shows it. A page of the
app at the same URL takes precedence, e.g. to add a note to the list of news in Next.js:

```tsx
// src/app/(admin)/admin/collections/news/page.tsx
async function News({ searchParams }: Pick<PageProps<"/admin/collections/news">, "searchParams">) {
	const { locale } = await searchParams;
	const page = await loadCollection(cms, await getSession(cms), {
		collection: "news",
		locale: typeof locale === "string" ? locale : null,
	});

	if (page.type === "not-found") notFound();
	if (page.type === "redirect") redirect(page.location);

	return (
		<>
			<title>{getPageTitle(page.title)}</title>
			<Note intent="info">News are also sent as a newsletter, every Monday.</Note>
			<CollectionView {...page.props} />
		</>
	);
}

export default function NewsPage(props: PageProps<"/admin/collections/news">) {
	return (
		<Suspense fallback={<PageLoader />}>
			<News searchParams={props.searchParams} />
		</Suspense>
	);
}
```

And in Astro:

```astro
---
// src/pages/admin/collections/news/index.astro
const { session } = Astro.locals;
const locale = Astro.url.searchParams.get("locale");
const page = await loadCollection(cms, session, { collection: "news", locale });

if (page.type === "not-found") return new Response(null, { status: 404 });
if (page.type === "redirect") return Astro.redirect(page.location);
---

<AdminLayout title={getPageTitle(page.title)}>
	<Note intent="info">News are also sent as a newsletter, every Monday.</Note>
	<CollectionView {...page.props} client:load />
</AdminLayout>
```

| Page                     | Components                                                          |
| ------------------------ | ------------------------------------------------------------------- |
| the dashboard            | `DashboardView`                                                     |
| the list of a collection | `CollectionView`                                                    |
| the media library        | `PageHeader`, `MediaUploader`, and `MediaGrid`                      |
| a file                   | `MediaDetails` with `props.details`, the editor with `props.editor` |
| entries and singletons   | the editor                                                          |
| signing in               | `LoginView`                                                         |

- The editor needs the config of the app. In Next.js, it is the component created with `createEntryEditor()`. In Astro, it
  is `EntryEditor` from `@acdh-oeaw/cms/astro/components/entry-editor`, with `client:only="react"`.
- In Astro, `MediaUploader`, and `CollectionView`, for its search and filter, need `client:load`. Add `export const prerender = false` to pages, unless `output` is
  `"server"`, and restart the dev server after adding a page which replaces a default one.
- To replace the dashboard in Next.js, rename `[[...path]]` to `[...path]`, and add a `page.tsx` next to it.
- `@acdh-oeaw/cms/admin/messages` has the English texts for titles, errors, and validation issues.

For an editor of your own, or no default pages at all, see [an admin UI of your own](custom-ui.md).

## Changing content from a page

A page can also change content, with components of its own. For example, `loadDashboard()` returns all drafts, with their
`target` and `revision`, which is what the client for the API needs:

```ts
import { createEntryClient } from "@acdh-oeaw/cms/editor";

const client = createEntryClient(draft.target);

await client.requestReview({ revision: draft.revision }); // returns the new revision, for the next change
await client.requestChanges({ revision, note: "Please add a link." }); // or `approve()`, only for editors
await client.publish({ revision }); // without `data`, publishes the draft as it was saved
```

The API checks the role, and that no one else changed the draft since. The example app for Next.js has
[a board](https://github.com/acdh-oeaw/cms/tree/main/apps/example-next/src/app/%28admin%29/admin/board) for drafts, on
which cards are moved from one status to the next.

## Styles

For layouts, write CSS, e.g. a CSS module, or [use Tailwind](#tailwind).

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

Other custom properties, and classes which start with `cms:`, are internal.

### Tailwind

All classes of the admin UI start with `cms:`, so Tailwind 4 can be used without a prefix on pages of your own. Add a
stylesheet for them, with the theme of the admin UI:

```css
/* src/styles/admin.css */
@layer theme, base, components, utilities;

@import "tailwindcss/theme.css" layer(theme);
@import "@acdh-oeaw/cms/admin/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities) source(none);

/** Only the admin pages of the app. */
@source "../app/(admin)";
```

- Load it on admin pages only, after the stylesheet of the admin UI: with the `styles` option in Astro, or in the admin
  layout in Next.js.
- Do not import `tailwindcss` as a whole: the admin UI already has its base styles.
- Of Tailwind's colours, only those of the admin UI exist, e.g. `bg-card`, `text-muted-fg`, or `border-border`.
- Classes passed to components of the admin UI, e.g. `<Card className="p-8">`, override their own.

## Access

The proxy, or middleware, redirects users who are not signed in from pages below `/admin`. In Next.js, also check the
session in the page itself, with `getSession(cms)`, before reading drafts. Do this in a component below `<Suspense>`, since Next.js reports pages which wait for
the session, or other data, without one. API routes for such a page are not protected, see
[the rules](../agents.md#rules).
