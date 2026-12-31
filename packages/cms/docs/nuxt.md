# Nuxt

Needs Nuxt 4 with Nitro 3, which Nuxt uses when `nitro` is a dependency of the app. The module adds the API, previews, a
cache for pages, and the [admin UI](#admin-ui). See also
[the example app](https://github.com/acdh-oeaw/cms/tree/main/apps/example-nuxt).

## Setup

```sh
bun add @acdh-oeaw/cms nitro nuxt sharp valibot vue
bun add @lucide/vue @tiptap/vue-3 @ui-sdk/core @ui-sdk/vue
```

The packages in the second line are only needed for the admin UI, i.e. not with [one of your own](custom-ui.md).

`sharp` is only needed to resize images in the site itself, i.e. not with imgproxy. Describe the [content](content.md) in
`shared/cms/config.ts`, and add these files:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
	future: { compatibilityVersion: 5 },
	modules: ["@acdh-oeaw/cms/nuxt"],
	cms: {
		server: "~~/server/cms/server.ts",
		admin: { config: "~~/shared/cms/config.ts", brand: { name: "Example" } },
	},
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
import { defineEventHandler } from "nuxt/server";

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

The pages of the admin UI, at `/admin`, are made with Vue, and [UI SDK](https://ui-sdk.dev). They are only added with the
option `admin`:

| Option         | Description                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| `config`       | the module which exports the `config`. The browser imports it too, so it must not import server-only code |
| `blockEditors` | the module which exports [components for custom blocks](#editors-for-custom-blocks) as `blockEditors`     |
| `brand`        | the `name`, and the urls of a `logo`, and an `icon`                                                       |
| `navigation`   | further links for the navigation, with `href`, `label`, and `icon`                                        |
| `styles`       | stylesheets for the admin UI, e.g. to set `--palette-primary`                                             |

- The global styles of the site do not apply to these pages, and neither do its layouts. But what `app.vue` renders around
  `<NuxtPage>` is also shown there, so the header of the site belongs in a layout.
- The URLs have no prefix for the language with `@nuxtjs/i18n`.
- Pages of the app in `app/pages/admin/` take precedence, and are only shown to signed-in users. Add them to `navigation`,
  and wrap them in the layout of the admin UI:

```vue
<!-- app/pages/admin/authors.vue -->
<script setup lang="ts">
import { AdminLayout } from "@acdh-oeaw/cms/nuxt/admin-layout";
</script>

<template>
	<AdminLayout title="Authors"><h1>Authors</h1></AdminLayout>
</template>
```

Style these pages with scoped styles, and the design tokens of the admin UI, e.g. `var(--border)`. Their API routes have to
check the session themselves, see [reading content](#reading-content).

To build another admin UI, leave out the option, and see [an admin UI of your own](custom-ui.md).

### Editors for custom blocks

Components of your own can replace the form of a custom block, or a section, and what is shown while it is closed. Set the
option `admin.blockEditors` to `"~/cms/block-editors.ts"`, and export them by the name of the block:

```ts
// app/cms/block-editors.ts
import type { BlockEditors } from "@acdh-oeaw/cms/nuxt/block-editor";

import CalloutEditor from "./callout-editor.vue";
import CalloutPreview from "./callout-preview.vue";

export const blockEditors: BlockEditors = {
	callout: { form: CalloutEditor, preview: CalloutPreview },
};
```

```vue
<!-- app/cms/callout-editor.vue -->
<script setup lang="ts">
import { BlockField, useBlockForm } from "@acdh-oeaw/cms/nuxt/block-editor";

import type { callout } from "../../shared/cms/config.ts";

const { value, setValue } = useBlockForm<typeof callout>();
</script>

<template>
	<BlockField :path="['text']" />
	<button type="button" @click="setValue(['tone'], 'warning')">Make it a warning</button>
	<p>Preview: {{ value.text }}</p>
</template>
```

`value`, `issues`, `showIssues`, and `locale` are refs. Everything else works
[like in React](admin-ui.md#editors-for-custom-blocks).

## Rich text

`@acdh-oeaw/cms/nuxt/rich-text` exports a component which renders rich text. Pass components for custom blocks, which
receive the values of the block as props:

```vue
<RichText :value="value" :blocks="{ callout: ContentCallout }" />
```
