# @acdh-oeaw/cms

A modular CMS: a typed content schema, an admin UI at `/admin` with drafts, previews, reviews, and comments, and a media library.
Where content and files are stored, and how editors sign in, are interchangeable layers. Content can be stored in a GitHub
repository, or with a storage adapter of your own.

It comes with adapters for [Astro](https://astro.build), [Next.js](https://nextjs.org), and [Nuxt](https://nuxt.com), the
last of which does not include the pages of the admin UI. [Other frameworks](docs/custom-ui.md#other-frameworks) can be
connected too.

Public pages can be rendered on demand, or prerendered at build time, see [Astro](docs/astro.md#rendering), and
[Next.js](docs/next.md#reading-content-and-caching). The admin UI needs a server in both cases, but does not have
to be part of the site, see [sites without a server](docs/astro.md#sites-without-a-server).

## Documentation

- [Astro](docs/astro.md), [Next.js](docs/next.md), and [Nuxt](docs/nuxt.md): setup, rendering, caching, previews, and customising the admin UI
- [Content](docs/content.md): define collections and fields, read content, and change the schema
- [Admin pages of your own](docs/admin-ui.md): components, and styles
- [An admin UI of your own](docs/custom-ui.md): with other components
- [Layers](docs/layers.md): storage, assets, auth, images, search, and webhooks

There are complete example sites for [Astro](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro),
[Astro with prerendered pages](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro-prerendered),
[Astro without a server](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro-static),
[Next.js](https://github.com/acdh-oeaw/cms/tree/main/apps/example-next), and
[Nuxt](https://github.com/acdh-oeaw/cms/tree/main/apps/example-nuxt).

### For coding agents

[`agents.md`](agents.md) is a summary of what to look out for. It is part of the package, like all of the documentation,
so it matches the installed version. Point agents to it in the `AGENTS.md` or `CLAUDE.md` of your app:

```md
This site uses `@acdh-oeaw/cms`. Before changing content, its schema, or code which reads it, read
`node_modules/@acdh-oeaw/cms/agents.md`.
```

## Limitations

- Routes are fixed: `/admin`, `/api/cms`, `/api/webhooks`, and `/media`. A base path is not supported.
- Content must be stored below `content/`, and published content is read from the `main` branch.
- The admin UI is in English.
- Sites without any server are only supported [with Astro](docs/astro.md#sites-without-a-server). The admin UI is then part of the
  development server, or hosted separately.
