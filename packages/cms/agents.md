# Using `@acdh-oeaw/cms`

For coding agents, and anyone in a hurry: what to know before changing an app which uses this package. A modular CMS:
content is JSON, validated by a typed schema, and edited in an admin UI at `/admin`.

Read what you need from `node_modules/@acdh-oeaw/cms/`, which matches the installed version:

- [`docs/content.md`](docs/content.md): define collections and fields, read content, the format of content files
- [`docs/astro.md`](docs/astro.md): setup, on-demand and prerendered pages, caching, previews, and customising the admin UI in Astro
- [`docs/next.md`](docs/next.md): the same for Next.js
- [`docs/nuxt.md`](docs/nuxt.md): setup, reading content, caching, and previews in Nuxt
- [`docs/admin-ui.md`](docs/admin-ui.md): components, and styles, for admin pages of your own
- [`docs/custom-ui.md`](docs/custom-ui.md): build another admin UI, e.g. with a different component library
- [`docs/layers.md`](docs/layers.md): storage, assets, auth, images, search, and webhooks, and how to write your own

Apps usually keep the schema in `src/cms/config.ts`, and the server setup in `src/cms/server.ts`. Everything is typed by
the config, so run the type checker after every change to it. Do not import from `dist/`: only the entry points in
`exports` of `package.json` are public.

## Rules

1. **Never import server-only code in the config module.** It is loaded in the browser too. Secrets belong in the server
   module.
2. **Do not cache drafts.** Read content through the framework's helpers - `Astro.locals.content` in Astro,
   `getContent()` in Next.js, and Nuxt - which return drafts in previews, and take care of cache tags.
   - Never store what they return in a module-level variable, or a cache of your own.
   - `cms.createReader()` always reads published content, but adds no cache tags: whatever you cache with it is
     **not** updated when someone publishes. It is the right one at build time, e.g. in `getStaticPaths()`, or
     `generateStaticParams()`.
3. **Changing the schema does not change existing content.** Content which does not match throws a
   `ContentValidationError` when it is read, and takes the page down. See
   [changing the schema](docs/content.md#changing-the-schema). Run `bunx --bun acdh-cms check-content` after every change.
4. **Use `media` as the name of the media collection**, created with `createMediaCollection()`. It is required.
5. **`/admin`, `/api/cms`, `/api/webhooks`, and `/media` belong to the CMS.** Do not add pages or rewrites there, except
   for admin pages of your own. If a collection's entries have URLs at the root, e.g. `/[id]`, reserve these IDs, and
   those of other routes, with `id.validation`.
6. **Render images and rich text with the components of this package.** Do not build `/media` URLs by hand, use
   `cms.getImageUrl()`. Pass a component for every custom block of a rich text field, a missing one throws.
7. **Do not weaken auth.** The API and the functions which load admin pages check sessions themselves, and `cms.drafts`
   and `cms.getMedia()` check the role of the `actor` who changes something: pass the session, and `role: "system"` only
   in scripts. Reading drafts with `cms.drafts` is not checked. In pages and API routes you add, check the session with `getSession(cms)` in Next.js, `getSession(cms, event)` in Nuxt, or `cms.getAuth().getSession(cookies)`. The development
   provider signs in anyone, and is refused outside of the dev server on purpose - do not work around this.
8. **Everything returned by a query may be missing.** `entry()` and `singleton()` return `undefined`, `entries()`
   leaves out IDs without an entry, and a referenced entry may have been deleted. With a locale, an entry may also exist
   without being translated: check `isTranslated`.
9. **Prerendered pages are supported, as much as pages rendered on demand.** Keep what the site does: do not switch an Astro
   site to `output: "server"`, or remove `prerender = true`, because of the CMS. Prerendered Astro pages need a new build
   after publishing, and pages of their own for previews, see [rendering](docs/astro.md#rendering). Only the admin UI, its
   API, and `/media` need a server - and with `static: true` in the options of the Astro integration, the site has none: do not
   add an adapter, or pages with `prerender = false`, see [sites without a server](docs/astro.md#sites-without-a-server).

## If something does not work

| Symptom                                                         | Likely cause                                                                                                                                                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Published changes do not show up                                | Content was cached without tags, see rule 2. If it was pushed to GitHub instead of published in the admin UI: there is no webhook. If the page is prerendered with Astro: there was no new build |
| `ContentValidationError`                                        | The schema changed, or a file was edited by hand. The message names the file, and the field                                                                                                      |
| "The configured auth provider or authorizer lets anyone in ..." | The development provider is used in a production build. In Next.js also: `withCms()` is missing in `next.config.ts`. In Nuxt: the module is missing in `nuxt.config.ts`                          |
| 403 when saving                                                 | The request's origin is not the site's own, e.g. behind a proxy which changes the host. Or the user is a contributor, who cannot publish                                                         |
| Uploads fail with larger files                                  | The body size limit of the server, or of a proxy in front of it, is lower than `maxUploadSize`, 20 MB by default                                                                                 |
| Sign-in fails, or does not last                                 | `baseUrl` is not the public URL: the callback URL, and whether cookies are `secure`, depend on it. Or the secret is different in each instance                                                   |
| Bundling fails with Node.js or Bun modules in the browser       | The config module imports server-only code, see rule 1                                                                                                                                           |
