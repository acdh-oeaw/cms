# Nuxt

Needs Nuxt 4. The module adds the API, previews, and a cache for pages. It does not add the pages of the admin UI: copy
them from [the example app](https://github.com/acdh-oeaw/cms/tree/main/apps/example-nuxt), see [admin UI](#admin-ui).

## Setup

```sh
bun add @acdh-oeaw/cms nuxt react react-dom sharp valibot
```

`sharp` is only needed to resize images in the site itself, i.e. not with imgproxy. `react` is only needed for the admin UI.
Describe the [content](content.md) in `shared/cms/config.ts`, and add these files:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
	modules: ["@acdh-oeaw/cms/nuxt"],
	cms: { server: "~~/server/cms/server.ts" },
});
```

```ts
// server/cms/server.ts - see layers.md for the options
import { createCms } from "@acdh-oeaw/cms";

import { config } from "../../shared/cms/config.ts";

export const cms = createCms({ config /* ... */ });
```

```ts
// server/cms/content.ts
import { createGetContent } from "@acdh-oeaw/cms/nuxt/server";

import { cms } from "./server.ts";

export const getContent = createGetContent(cms);
```

The module handles requests to `/api/cms`, `/api/webhooks`, and `/media`, and sends visitors without a session to the
sign-in page, for `/admin`, and previews.

## Reading content

Pages get their content from API routes of the site, which read it with `getContent(event)`:

```ts
// server/api/content/news/index.get.ts
import { getContent } from "../../../cms/content.ts";

export default defineEventHandler(async (event) => {
	const content = await getContent(event);

	return content.list("news");
});
```

Anyone can call these routes, so only return what the site shows. In routes which need a session, check it with
`getSession(cms, event)` from `@acdh-oeaw/cms/nuxt/server`: the module does not guard the API of the site.

## Previews

With `?preview`, `getContent()` returns drafts, for signed-in users, and responds with 401 for everyone else. Pages must pass
the parameter on to the API, as in the composable below.

## Caching

With `cms: { pageCache: true }`, rendered pages are kept in memory until the content they show changes. Pages need to tell
what they show, and are not kept otherwise. Load their content with a composable like this:

```ts
// app/composables/use-content.ts
import { collectCacheTags } from "@acdh-oeaw/cms/nuxt/cache";

export async function useContent<T>(path: string) {
	const { preview } = useRoute().query;
	const event = useRequestEvent();
	const { data, error } = await useFetch<T>(`/api/content/${path}`, {
		query: { preview: preview !== undefined ? "" : undefined },
		onResponse({ response }) {
			if (event != null) {
				collectCacheTags(event, response.headers);
			}
		},
	});

	if (error.value != null) {
		throw createError({ status: error.value.status ?? 500, fatal: true });
	}

	return data;
}
```

- Every instance of the server has a cache of its own, and only knows about changes it handles itself. Do not enable it with
  more than one instance, or on serverless platforms.
- Pages with a query, and drafts, are never kept, and neither is anything in `nuxt dev`.
- Pages must not depend on cookies, or on content which was not read with `getContent()`: they would be shown to everyone, or
  stay outdated for up to a day.

## Admin UI

The example app has an admin UI in Vue, with [UI SDK](https://ui-sdk.dev). Its editor has
fields for text, numbers, dates, options, references, and groups, lists, and sections of them. Entries with other fields, contributors, drafts which
are reviewed, and media use the React components of the default admin UI, which are rendered inside of it. The editor in Vue
has no comments, history, or list of changes yet. Copy `app/admin/`, `app/pages/admin/`,
`app/styles/admin.css`, `app/styles/admin-ui-sdk.css`, `server/admin/`, and `server/api/admin/`, and add what they use:

```sh
bun add @lucide/vue @ui-sdk/core @ui-sdk/vue
```

The stylesheet of UI SDK is only added to pages without React components: it selects elements by their `data-slot`
attributes, and the React components use some of the same names, e.g. for menus. To build another
admin UI, see [an admin UI of your own](custom-ui.md).
