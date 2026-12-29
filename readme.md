# CMS

Monorepo for the `@acdh-oeaw/cms` package, and example apps.

## Layout

- `packages/cms` – the `@acdh-oeaw/cms` library
- `apps/example-astro` – example Astro site consuming the built library (`packages/cms/dist`) via `workspace:*`
- `apps/example-astro-prerendered` – a smaller Astro site, whose public pages are built ahead of time, with previews, a deploy hook,
  and search with [Pagefind](https://pagefind.app)
- `apps/example-astro-static` – a small Astro site without a server, whose content is edited in the development server
- `apps/example-next` – the same site with Next.js
- `apps/example-nuxt` – the same site with Nuxt. It adds the pages of the admin UI itself, in `app/admin`, and
  `server/admin`, because the module does not include them. The site uses components of [UI SDK](https://ui-sdk.dev)
- `e2e` – tests of the admin UI in a browser

See [the package readme](packages/cms/readme.md) for how to use the library. Its documentation, in `packages/cms/docs` and `packages/cms/agents.md`, is published with
the package, so keep it up to date with changes to the public API.

## Development

### Prerequisites

- [Bun](https://bun.com) 1.5 or later (CI uses the version range in `devEngines.packageManager` in `package.json`)

### Setup

```sh
bun install
```

### Scripts

```sh
bun run dev           # build packages/cms, then run the Astro example at http://localhost:4321
bun run dev:astro-prerendered # the same with the prerendered Astro example
bun run dev:astro-static # the same with the static Astro example
bun run dev:next      # the same with the Next.js example, at http://localhost:3000
bun run dev:nuxt      # the same with the Nuxt example, at http://localhost:3000
bun run build         # build packages/cms to dist (JS, d.ts, Astro components, and CSS)
bun run build:examples # build the example apps
bun run test          # bun test
bun run lint:check    # bun lint (lint:fix to apply fixes)
bun run format:check  # bun fmt --check (format:fix to write)
bun run content:check # check the content of the example apps - needs a build of packages/cms
bun run types:check   # tsc, including .astro files - needs a build of packages/cms
bun run validate      # all of the above
bun run test:browser  # tests of the admin UI in a browser, not part of validate
```

The example apps need no setup: they sign in a local user, and read and write their `content` directory. To try the other
adapters, see `.env.example` in each of them. They use the built library, so run `build` again after changing it.

The browser tests build and run the Next.js example, and the prerendered Astro example, with a simulated GitHub, for storage, the push webhook, and sign-in as an
editor, or a contributor. So they need no setup, except for a browser, and do not change any content. Install the browser once, with
`bunx playwright install chromium` in `e2e`. Name tests `*.browser.ts`. They use the ports 3457 to 3460.

The [validate workflow](.github/workflows/validate.yaml) runs `bun run validate`, and the browser tests, on every pull request.

### Examples

Show new features in at least one of the example apps, so that there is working code to copy, and to test in a browser. Link to it
from the documentation of the feature.

### Errors

- Use a named error, i.e. a `TaggedError`, if a caller might handle it. Return it as a `Result` if it is an expected
  outcome, e.g. a conflict.
- Use a plain `Error`, with a message which says what to change, for mistakes in the setup, and for bugs.

## Releases

Versioning and changelogs are managed with [changesets](https://github.com/changesets/changesets).
Only `@acdh-oeaw/cms` is released; the private example apps are not versioned.

Changelog entries link to the GitHub commit, PR and author, so `changeset:version` needs a
`GITHUB_TOKEN` (with `read:user` and `repo:status` scopes), either in the environment or in `.env`.

Changesets publishes with npm, which refuses to run unless `devEngines` allows it. This is why npm and Node.js are listed
there, use Bun for everything else.

```sh
bun run changeset:add       # describe a change (pick packages + bump type)
bun run changeset:status    # list pending changesets
bun run changeset:version   # apply changesets: bump versions, write CHANGELOG.md, update bun.lock
bun run changeset:publish   # build and publish to npm (uses npm publish under the hood)
```

On every push to `main`, the [release workflow](.github/workflows/release.yaml) either opens/updates
a "version packages" pull request (when there are pending changesets), or – once that pull request
is merged – publishes to npm via trusted publishing and creates GitHub releases.
