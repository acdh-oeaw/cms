# Astro

## Setup

```sh
bun add @acdh-oeaw/cms @astrojs/react react react-dom sharp valibot
```

`sharp` is only needed to resize images in the site itself, i.e. not with imgproxy. The site needs `output: "server"`,
and an adapter whose limit for request bodies admits uploads, 20 MB by default.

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
	output: "server",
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

## Previews

Add `?preview` to the URL of a page to render it with all drafts, for signed-in users. This needs nothing else, as long as
the page reads content with `Astro.locals.content`.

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
- Pages which read content must not be prerendered: do not add `export const prerender = true`.
- Calling `Astro.cache.set({ maxAge })` after `Astro.cache.set(false)`, e.g. in a component, enables caching again.
- If the root of the site has a dynamic route, e.g. `/[id]`, add a `500.astro`, and reserve the ID `500`: the dynamic
  route would otherwise be rendered for errors.
- The `base` option is not supported.
