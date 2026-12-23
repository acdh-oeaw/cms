# @acdh-oeaw/cms

A git-based cms for [astro](https://astro.build) sites: a typed content schema, an admin ui at `/admin` with drafts,
previews, and reviews, and a media library. Where content and files are stored, and how editors sign in, are
interchangeable layers.

## Setup

```sh
bun add @acdh-oeaw/cms @astrojs/react react react-dom sharp valibot
```

`sharp` is only needed to resize images in the site itself, i.e. not with imgproxy. The site needs `output: "server"`,
and an adapter whose limit for request bodies admits uploads, 20mb by default.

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

The **config** module describes the content. It is also loaded in the browser, by the admin ui, so it must not import
server-only code. The `media` collection is required.

```ts
// src/cms/config.ts
import { collection, createMediaCollection, defineConfig, fields } from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

export const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				content: fields.richText({ label: "Content", marks: ["bold", "link"], nodes: ["heading"] }),
			},
			preview: (entry) => `/news/${entry.id}`,
		}),
	},
});
```

The **server** module picks an implementation for each layer.

```ts
// src/cms/server.ts
import { createCms } from "@acdh-oeaw/cms";
import { createAllowlistAuthorizer } from "@acdh-oeaw/cms/auth";
import { createGitHubAuthProvider } from "@acdh-oeaw/cms/auth/github";
import {
	createGitHubClient,
	createGitHubStorage,
	createStaticTokenProvider,
} from "@acdh-oeaw/cms/storage/github";

import { config } from "./config.ts";

const client = createGitHubClient({
	repository: "owner/repo",
	auth: createStaticTokenProvider(process.env.GITHUB_TOKEN!),
});

export const cms = createCms({
	config,
	baseUrl: "https://www.example.org",
	storage: createGitHubStorage({ client }),
	/** A function, so that a mistake here breaks the admin ui, but not the public site. */
	auth: () => ({
		provider: createGitHubAuthProvider({
			clientId: process.env.GITHUB_CLIENT_ID!,
			clientSecret: process.env.GITHUB_CLIENT_SECRET!,
		}),
		authorizer: createAllowlistAuthorizer({ editors: ["octocat"] }),
		secret: process.env.SESSION_SECRET!,
	}),
});
```

Pages read content with `Astro.locals.content`, which is typed by the config. The callback url for github is
`<site>/api/cms/auth/callback`.

```astro
---
import CmsImage from "@acdh-oeaw/cms/astro/components/cms-image.astro";
import RichText from "@acdh-oeaw/cms/astro/components/rich-text.astro";

const news = await Astro.locals.content.list("news");
---
```

See [the example app](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro) for a complete site.

## Layers

Each layer is an interface, exported from `@acdh-oeaw/cms`. Pass one of the included implementations to `createCms()`,
or your own.

| Layer           | Option     | Interface                    | Included                                                                       |
| --------------- | ---------- | ---------------------------- | ------------------------------------------------------------------------------ |
| Content storage | `storage`  | `ContentStorage`             | `./storage/github`, `./storage/filesystem` (for development)                   |
| Asset storage   | `assets`   | `AssetStorage`               | `./assets/repository` (default: next to the content), `./assets/s3`            |
| Auth            | `auth`     | `AuthProvider`, `Authorizer` | `./auth/github`, `./auth/development`, and authorizers in `./auth`             |
| Images          | `images`   | `ImageService`               | `./images/sharp` (default), `./images/imgproxy`                                |
| Site search     | `search`   | `SearchBackend`              | `./search/memory`, `./search/typesense`, to be used with `createSearchIndex()` |
| Webhooks        | `webhooks` | `ContentWebhook`             | `./webhooks/github`, served at `/api/webhooks/<name>`                          |

- **Content storage** versions json documents and files: named refs point to immutable revisions, and commits detect
  conflicts. Throw a `RateLimitError` when the backend asks to slow down, so that editors are told when to try again.
- **Asset storage**: media entries record the name of the storage which holds their file. To switch, add the new storage,
  set `uploadTo`, and keep the old one in `storages`, so that existing files are still served.
- **Auth** is split in two: a provider establishes who someone is, with a redirect flow, and an authorizer decides on
  every request whether they are a `contributor`, who can save drafts, upload media, and request reviews, or an
  `editor`, who can also publish and delete. Providers and authorizers marked `developmentOnly` are refused outside of
  `astro dev`.

`createS3AssetStorage()` takes a `Bun.S3Client`, or any object with the same few methods.

## Frameworks

The core - `createCms()`, all layers, and the api - does not depend on a framework. What does is in `./astro`: the
integration, the middleware, and components. An adapter for another framework provides these parts:

- **Api**: `createApiHandler(cms)` returns a function which handles all requests below `apiPaths`, and guards itself. It
  gets a standard `Request`, and access to cookies and the cache, see `RequestContext`, and returns a `Response`.
- **Content**: `cms.createReader({ onRead })` calls `onRead` with the tags to add to whatever is cached, and
  `cms.createPreviewReader(drafts)` reads drafts, whose results must never be cached.
- **Admin ui**: pages load their data with the functions in `src/admin/pages.ts`, and render it with the react
  components in `src/admin/views`. These are not exported yet.

## Caching

With an [astro cache provider](https://docs.astro.build/en/guides/caching/), pages are tagged with the content they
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

Previews, the admin ui, files below `/media`, and responses with a 5xx status are never cached by the provider,
whatever a page or `routeRules` say. To also apply what components set, the middleware renders pages completely before
they are sent, instead of streaming them, see [astro#18499](https://github.com/withastro/astro/issues/18499).

With github storage, changes which are pushed to the repository are only noticed right away with a webhook for push
events, see `createGitHubWebhook()`.

## Customising the admin ui

- `styles` adds stylesheets, e.g. to set `--palette-primary` or `--cms-font-sans` on `:root`.
- `navigation` adds links, e.g. to a page of your own below `/admin`, which only signed-in users can open. Use
  `./astro/components/admin-layout.astro` for its layout, with the react components
  `./admin/components/page-header` and `./admin/components/stats-table`.
- `middleware: false` leaves out the middleware, for apps which call `onRequest` from
  `@acdh-oeaw/cms/astro/middleware` in their own, e.g. to skip it for health checks. Without it, the pages of the admin
  ui do not work. The api guards itself.

The admin ui is in english. To keep the strings of other languages out of the client bundle, add
`@react-aria/optimize-locales-plugin` with `locales: ["en"]`.

## Limitations

- Routes are fixed, and astro's `base` option is not supported.
- Content must be stored below `content/`, and published content is read from the `main` branch.
