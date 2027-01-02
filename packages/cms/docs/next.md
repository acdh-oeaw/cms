# Next.js

Needs Next.js 16.5 or later, with the App Router and Cache Components.

## Setup

```sh
bun add @acdh-oeaw/cms next react react-dom sharp valibot
bun add @tiptap/react lucide-react react-aria-components
```

The packages in the second line are only needed for the admin UI, i.e. not with [one of your own](custom-ui.md).

`sharp` is only needed to resize images in the site itself, i.e. not with imgproxy. Describe the
[content](content.md) in `src/cms/config.ts`, and add these files:

```ts
// next.config.ts
import { withCms } from "@acdh-oeaw/cms/next/config";

export default withCms({ partialPrefetching: true });
```

If the config is a function, pass that: `withCms((phase) => ({ /* ... */ }))`.

```ts
// src/cms/server.ts - see layers.md for the options
import { createCms } from "@acdh-oeaw/cms";
import { createSingleton } from "@acdh-oeaw/cms/next";

import { config } from "./config.ts";

export const cms = createSingleton("cms", () => createCms({ config /* ... */ }));
```

```ts
// src/cms/content.ts
import {
	type ContentQuery,
	createCmsImage,
	createGetContent,
	readContent,
} from "@acdh-oeaw/cms/next";
import { cacheLife } from "next/cache";

import { cms } from "./server.ts";

/** Has to be in the app, because of `"use cache"`. Only reads published content. */
async function readCached(query: ContentQuery): Promise<unknown> {
	"use cache";

	cacheLife("max");

	return readContent(cms, query);
}

export const getContent = createGetContent(cms, readCached);
export const CmsImage = createCmsImage(cms, getContent);
```

```ts
// src/cms/route-handlers.ts
import { createRouteHandlers } from "@acdh-oeaw/cms/next";

import { cms } from "./server.ts";

export const { DELETE, GET, HEAD, POST, PUT } = createRouteHandlers(cms);
```

```ts
// src/app/api/cms/[...path]/route.ts
// src/app/api/webhooks/[...path]/route.ts
// src/app/media/[...path]/route.ts
export { DELETE, GET, HEAD, POST, PUT } from "<path to>/cms/route-handlers.ts";
```

```ts
// src/proxy.ts
import { createProxy } from "@acdh-oeaw/cms/next/proxy";

import { cms } from "./cms/server.ts";

export const proxy = createProxy(cms);

/** All pages, but neither API routes, nor files. */
export const config = { matcher: ["/((?!api/|media/|_next/|.*\\..*).*)"] };
```

The admin UI has a root layout of its own, so that its styles do not mix with the site's. Move the site's pages and
layout to a route group, e.g. `src/app/(site)`, and do not keep an `src/app/layout.tsx`.

```ts
// src/cms/entry-editor.ts - the config is not serialisable, so the browser needs to import it
"use client";

import { createEntryEditor } from "@acdh-oeaw/cms/next/entry-editor";

import { config } from "./config.ts";

export const EntryEditor = createEntryEditor(config);
```

```tsx
// src/app/(admin)/admin/layout.tsx
import { createAdminLayout } from "@acdh-oeaw/cms/next/admin";

import { cms } from "../../../cms/server.ts";

export default createAdminLayout(cms, { brand: { name: "My site", logo: "/logo.svg" } });
```

```tsx
// src/app/(admin)/admin/[[...path]]/page.tsx
import { createAdminPage } from "@acdh-oeaw/cms/next/admin";

import { EntryEditor } from "../../../../cms/entry-editor.ts";
import { cms } from "../../../../cms/server.ts";

export default createAdminPage(cms, { brand: { name: "My site" }, EntryEditor });
```

To replace the form of a custom block, pass `blocks` to `createEntryEditor()`, see
[editors for custom blocks](admin-ui.md#editors-for-custom-blocks).

See [the example app](https://github.com/acdh-oeaw/cms/tree/main/apps/example-next) for a complete site.

## Reading content, and caching

Prerendered pages are supported, and do not need a new build after publishing: Next.js renders them again when their content
changes - for dynamic routes, see the note on `generateStaticParams()` below. Fully static sites, with `output: "export"`, are not, since the admin UI needs a server.

Read content with `getContent()`, in any server component. What it reads is cached by `readCached()`, see
[above](#setup), with cache tags. Publishing invalidates these right away, so content can be cached for long:

```tsx
export default async function NewsPage() {
	const content = await getContent();
	const news = await content.list("news");

	return news.map((entry) => <h2 key={entry.id}>{entry.data.title}</h2>);
}
```

Render rich text with `RichText` from `@acdh-oeaw/cms/components/rich-text`. Custom blocks are passed as `blocks`, by
name, and get the block's fields as props: `<RichText value={data.content} blocks={{ callout: Callout }} />`.

- **Do not call `getContent()` in functions with `"use cache"`**, or render `CmsImage` in them. This works for visitors, but
  fails in previews, which need the session, and cached functions cannot read cookies. To cache something expensive, pass
  the content to it.
- **Reads of published content can be from different revisions**, since each one is cached on its own. If something is
  published while a page is rendered, it can e.g. have the previous list of entries, but the new version of one of them.
  Publishing invalidates what changed, so the page is rendered again with the next request. Where reads have to match,
  e.g. for an export, use a single `cms.createReader()` for all of them.
- To read the latest published content, without caching, use `cms.createReader()`, below a `<Suspense>`.
- **For a site in several languages**, call `getContent({ locale })`, see [below](#several-languages).
- **`generateStaticParams()` is a trade-off**, because of a bug in Next.js 16.5.3, see
  [next.js#101927](https://github.com/vercel/next.js/pull/101927). Only dynamic routes, e.g. `/news/[id]`, are affected:
  - With it, pages are prerendered, and served as finished HTML. But after every change, the first request to a changed
    page shows its content from build time, which looks as if publishing had failed. Later requests are correct. Read the
    IDs with `cms.createReader()`, since `getContent()` does not work at build time.
  - Without it, as in the example app, changes show right away, but pages are rendered for every request, from cached
    content. `params` are then only known at request time, which Next.js refuses to build, unless you either set
    `export const instant = false`, which confirms that visitors wait for the page, and does not change how it is rendered,
    or read `params` below a `<Suspense>`, whose fallback is shown until the content arrives.
- For pages which change with time, e.g. upcoming events, get the current date in a function with `"use cache"`, and limit
  its lifetime with `cacheLife()`, see the events in the example app.
- `notFound()` in a page with `params` shows the not-found page, with `noindex`, but the status is 200. This is
  [how Next.js works](https://nextjs.org/docs/app/api-reference/file-conventions/loading#status-codes) with Cache
  Components.

## Previews

Links to previews in the admin UI end in `?preview`. The proxy turns them into Next.js' Draft Mode, in which
`getContent()` returns drafts to signed-in users, and nothing is cached. It applies to the whole site, until it is ended with a link to
`/api/cms/preview/exit`. Add a note with that link to the site's layout, for when `(await draftMode()).isEnabled`. Use
`<a>`, not `<Link>`, which could be prefetched, and end the preview.

`getContent()` checks the session itself, since Draft Mode only says that a preview was started, and not who is asking.
Someone who has signed out, or lost access, gets published content. The proxy ends Draft Mode for them, and starts
previews, so it should run for all pages. If the app has a proxy already, call `createProxy(cms)` in it.

**`cms.drafts.list()` and `cms.createPreviewReader()` do not check anything.** Before calling them directly, check the
session with `getSession(cms)` from `@acdh-oeaw/cms/next`. This also applies to a note which shows the number of drafts.

Keep `/api` out of the `matcher`: Next.js limits the size of request bodies which pass through the proxy, and larger
uploads would fail.

## Several languages

[Translations](content.md#translations) work with any library for the texts of the site itself. The
[example app](https://github.com/acdh-oeaw/cms/tree/main/apps/example-next) uses [next-intl](https://next-intl.dev), see
its `src/i18n`:

- With the locale as the first segment of all pages, i.e. `app/(site)/[locale]/layout.tsx`, and read from
  `next/root-params` in `src/i18n/request.ts`, `getLocale()` and `getTranslations()` also work with `"use cache"`. Pass the
  locale to `getContent({ locale: await getLocale() })`.
- Combine the configs with `withCms(withNextIntl({ /* ... */ }))`.
- Combine the proxies, with the one of the CMS first, and without next-intl for `/admin`:

  ```ts
  // src/proxy.ts
  const cmsProxy = createProxy(cms);
  const intlProxy = createIntlProxy(routing); // from "next-intl/middleware"

  export async function proxy(request: NextRequest): Promise<NextResponse> {
  	const response = await cmsProxy(request);
  	const isAdmin = /^\/admin(\/|$)/.test(request.nextUrl.pathname);

  	return !response.ok || isAdmin ? response : intlProxy(request);
  }
  ```

- Do not import anything from `createNavigation()` in the config or the server module of the CMS, e.g. `getPathname()` for
  `preview`. The proxy and route handlers import these too, where Next.js does not allow `next/root-params`.
- Set `alternateLinks: false`, and add `hreflang` links with the `locales` of an entry instead. next-intl does not know
  which pages are translated. Its `x-default` also has no prefix, e.g. `/news`, so the proxy would have to redirect these
  paths too, and not only `/`.

## Customising the admin UI

- Import a stylesheet in the admin layout, e.g. to set `--palette-primary` or `--cms-font-sans` on `:root`.
- `navigation` in the options adds links, e.g. to a page of your own below `/admin`, which gets the same layout. Check the
  session there too, with `getSession(cms)` from `@acdh-oeaw/cms/next`, instead of relying on the proxy alone. Do so before
  loading data, since it also keeps Next.js from loading the data when it only prerenders the page for a link. See
  [admin pages of your own](admin-ui.md) for components and styles.

## Look out for

- `createSingleton()` is required. Next.js loads the server module separately for pages, route handlers, and the proxy,
  and with a CMS in each, pages could be cached with content from before a change.
- `withCms()` is required, also in development: it turns on Cache Components, and allows the development sign-in in
  `next dev` only.
- Secrets for auth are not needed for `next build`, if `auth` is a function. The content is, since pages are prerendered.
- With more than one instance, configure a shared [cache handler](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheHandlers),
  otherwise only the instance which handled a change shows it.
- `basePath` is not supported.
