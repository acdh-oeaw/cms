# @acdh-oeaw/cms

A git-based cms for [astro](https://astro.build) and [next.js](https://nextjs.org) sites: a typed content schema, an
admin ui at `/admin` with drafts, previews, and reviews, and a media library. Where content and files are stored, and how
editors sign in, are interchangeable layers.

## Documentation

- [Astro](docs/astro.md), and [next.js](docs/next.md): setup, caching, previews, and customising the admin ui
- [Content](docs/content.md): define collections and fields, read content, and change the schema
- [Layers](docs/layers.md): storage, assets, auth, images, search, and webhooks

There are complete example sites for [astro](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro) and
[next.js](https://github.com/acdh-oeaw/cms/tree/main/apps/example-next).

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
- The admin ui is in english.
