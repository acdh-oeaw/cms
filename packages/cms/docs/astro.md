# Astro

## Setup

```sh
bun add @acdh-oeaw/cms @astrojs/react react react-dom sharp valibot
bun add @tiptap/react lucide-react react-aria-components
```

The packages in the second line are only needed for the admin UI, i.e. not with [one of your own](custom-ui.md).

`sharp` is only needed to resize images in the site itself, i.e. not with imgproxy. The site needs an
adapter whose limit for request bodies admits uploads, 20 MB by default.

```ts
// astro.config.ts
import { cms } from "@acdh-oeaw/cms/astro";
import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
	adapter: node({ mode: "standalone", bodySizeLimit: 20 * 1024 * 1024 }),
	integrations: [
		react(),
		cms({
			config: "./src/cms/config.ts",
			server: "./src/cms/server.ts",
			brand: { name: "My site", logo: "/logo.svg" },
		}),
	],
	output: "server", // or "static", see "Rendering" below
	site: "https://www.example.org",
});
```

The **config** module, `src/cms/config.ts`, describes the [content](content.md), and the **server** module,
`src/cms/server.ts`, picks an implementation for each [layer](layers.md). The integration imports them, so they must export
`config` and `cms`.

Pages read content with `Astro.locals.content`, which is typed by the config.

```astro
---
import CmsImage from "@acdh-oeaw/cms/astro/components/cms-image.astro";
import RichText from "@acdh-oeaw/cms/astro/components/rich-text.astro";

const news = await Astro.locals.content.list("news");
---
```

Custom blocks of a rich text field are passed to `RichText` as `blocks`, by name, and get the block's fields as props:
`<RichText value={entry.data.content} blocks={{ callout: Callout }} />`.

See [the example app](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro) for a complete site.

For a site in several languages, read from `Astro.locals.content.withLocale(locale)`, see
[translations](content.md#translations).

## Rendering

Public pages can be rendered on demand, or prerendered at build time. Both are fully supported, also side by side in one
site. The admin UI, its API, and files below `/media` are always rendered on demand, so the site needs an adapter in both
cases - except for [sites without a server](#sites-without-a-server).

|                             | On demand                                                                      | Prerendered                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| In `astro.config.ts`        | `output: "server"`                                                             | `output: "static"`, or `prerender = true` in single pages                                              |
| After publishing            | changes are shown right away                                                   | changes are shown after a new build                                                                    |
| Previews                    | work with `?preview`                                                           | need pages of their own                                                                                |
| If content is not available | pages which are not [cached](#caching) fail                                    | pages stay up                                                                                          |
| Example                     | [example-astro](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro) | [example-astro-prerendered](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro-prerendered) |

Prerendering suits sites which do not change many times a day, and can wait for a build. See [prerendering](#prerendering) for
what it needs.

## Previews

Add `?preview` to the URL of a page to render it with all drafts, for signed-in users. This needs nothing else, as long as
the page reads content with `Astro.locals.content`. Prerendered pages cannot do this, see below.

## Prerendering

Prerendered pages read content like all others, with `Astro.locals.content`. Only `getStaticPaths()` has no
access to `Astro.locals`, so it needs a reader of its own:

```astro
---
// src/pages/news/[id].astro
import { cms } from "../../cms/server.ts";
import News from "../../components/news.astro";

export const prerender = true;

export async function getStaticPaths() {
	const news = await cms.createReader().list("news");

	return news.map((entry) => ({ params: { id: entry.id } }));
}

const entry = await Astro.locals.content.entry("news", Astro.params.id);
---

{entry != null && <News entry={entry} />}
```

**Previews** need pages which are rendered on demand. Set where they are in the config, and the admin UI links to
`/preview/news/hello?preview` instead of `/news/hello?preview`:

```ts
// src/cms/config.ts
export const config = defineConfig({
	previewPath: "/preview",
	// ...
});
```

Then add a page below this path for each prerendered one, with the same components:

```astro
---
// src/pages/preview/news/[id].astro
import News from "../../../components/news.astro";

export const prerender = false;

const entry = await Astro.locals.content.entry("news", Astro.params.id!);

if (entry == null) {
	return new Response(null, { status: 404 });
}
---

<News entry={entry} />
```

Pages below `previewPath` always show drafts, and need a session, also without `?preview`. `Astro.locals.preview.exitUrl` is
the URL of the public page. Links in the content lead to public pages, i.e. out of the preview.

**Publishing has to trigger a build.** Until it is done, the site shows the previous version, although the admin UI says
"Published". With the [`deployments`](layers.md#deployments) option, it also says when the site is up to date. Two ways to
trigger a build:

- Build on every push to the main branch of the content repository. This includes changes which are not made in the admin UI.
- Call a deploy hook in [`onEvent`](layers.md#notifications), for the events `published`, and `deleted`.

See [the prerendered example](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro-prerendered), which also has a
sitemap, and a search with [Pagefind](https://pagefind.app): it indexes the built pages, and searches in the browser, so
`search` can be left out of `createCms()`.

The build reads what is published from the storage, so it needs the same environment variables as the server for it. Pass
`auth` to `createCms()` as a function, so that the build does not need its secrets too.

**Sitemaps** of `@astrojs/sitemap` include the pages of the admin UI, unless you filter them:

```ts
// astro.config.ts
sitemap({
	filter(page) {
		return !/^\/admin(?:\/|$)/.test(new URL(page).pathname);
	},
});
```

## Sites without a server

If the site is hosted as static files, set `static`, and leave out the adapter:

```ts
// astro.config.ts
export default defineConfig({
	integrations: [
		react(),
		cms({
			config: "./src/cms/config.ts",
			server: "./src/cms/server.ts",
			static: true,
		}),
	],
});
```

All pages have to be prerendered, as described [above](#prerendering). Builds have no admin UI, and no API. To edit content, either

- run `astro dev`, which still has the admin UI, and commit the changes, or
- host the admin UI as another app, with a server, which uses the same config, and storage. Publishing has to trigger a
  build of the site.

**Files** are part of the build: whatever `CmsImage`, `resolveLinks()`, `cms.getImageUrl()`, `cms.getImageSrcSet()`, and
`cms.getMediaUrl()` return a URL for, while pages are rendered, is written to `media/`, with images in all requested sizes. The
build fails if a file is missing. Do not store these URLs elsewhere: those of resized images differ from those of a site
with a server. With [imgproxy](layers.md), images are resized by it instead, and only originals which it reads from the
site are included.

**Previews** with `?preview` need a server, so these sites have none.

`experimental.incrementalBuild`, and `experimental.parallelPrerender`, are not supported with this option.

See [the static example](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro-static).

## Caching

With an [Astro cache provider](https://docs.astro.build/en/guides/caching/), pages are tagged with the content they
read, and removed from the cache when it changes. How long they are cached is up to the app - without a `maxAge`, pages
are not cached at all:

```ts
// astro.config.ts
import { cacheKeyQueryParams, cms } from "@acdh-oeaw/cms/astro";
import { defineConfig, memoryCache } from "astro/config";

const day = 24 * 60 * 60;

export default defineConfig({
	cache: { provider: memoryCache({ query: { include: [...cacheKeyQueryParams, "page"] } }) },
	routeRules: { "/[...path]": { maxAge: day, swr: 7 * day } },
	// ...
});
```

If the provider only includes certain query parameters in cache keys, as above, these must include
`cacheKeyQueryParams` - `?preview` would otherwise show the cached public page.

Pages and components can deviate from this:

- `Astro.cache.set(false)` in a page: never cache it, e.g. search results.
- `Astro.cache.set({ maxAge, swr })`: replaces the values from `routeRules`. The last call wins.
- `limitMaxAge(Astro, seconds)`, from `@acdh-oeaw/cms/astro/cache`: for content which changes with time, e.g. a list of upcoming
  events until midnight. The strictest limit wins, so every component can set its own. It includes the time a page is
  served stale, unless this is allowed with `{ swr }`.

Previews, the admin UI, files below `/media`, and responses with a 5xx status are never cached by the provider,
whatever a page or `routeRules` say. To also apply what components set, the middleware renders pages completely before
they are sent, instead of streaming them, see [astro#18499](https://github.com/withastro/astro/issues/18499).

## Customising the admin UI

- `styles` adds stylesheets, e.g. to set `--palette-primary` or `--cms-font-sans` on `:root`.
- `head` is the path of an Astro component, which is rendered in the `<head>` of all admin pages, e.g. to use a
  [font](https://docs.astro.build/en/guides/fonts/) of the site, see below.
- `navigation` adds links, e.g. to a page of your own below `/admin`, which only signed-in users can open. Use
  `@acdh-oeaw/cms/astro/components/admin-layout.astro` for its layout, and see
  [admin pages of your own](admin-ui.md) for components and styles.
- `middleware: false` leaves out the middleware, for apps which call `onRequest` from
  `@acdh-oeaw/cms/astro/middleware` in their own, e.g. to skip it for health checks. Without it, the pages of the admin
  UI do not work. The API guards itself.
- `pages: false` leaves out the pages of the admin UI, to build [one of your own](custom-ui.md).
- `static: true` leaves out everything which needs a server, see [sites without a server](#sites-without-a-server).

To use a font which is configured with `fonts` in `astro.config.ts`, render it in the `head` component, and set
`--cms-font-sans` in a stylesheet:

```ts
cms({
	// ...
	head: "./src/cms/admin-head.astro",
	styles: ["./src/styles/admin.css"],
});
```

```astro
---
// src/cms/admin-head.astro
import { Font } from "astro:assets";
---

<Font cssVariable="--font-roboto" />
```

```css
/* src/styles/admin.css */
:root {
	--cms-font-sans: var(--font-roboto);
}
```

The admin UI is in English. To keep the strings of other languages out of the client bundle, add
`@react-aria/optimize-locales-plugin` with `locales: ["en"]`.

## Look out for

- `site` in `astro.config.ts` is not used by the CMS, set `baseUrl` in `createCms()`.
- Prerendered pages only change with a build, and need pages of their own for previews, see [prerendering](#prerendering).
- Calling `Astro.cache.set({ maxAge })` after `Astro.cache.set(false)`, e.g. in a component, enables caching again.
- If the root of the site has a dynamic route, e.g. `/[id]`, add a `500.astro`, and reserve the ID `500`: the dynamic
  route would otherwise be rendered for errors.
- The `base` option is not supported.
