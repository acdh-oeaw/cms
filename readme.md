# cms

Monorepo for the `@acdh-oeaw/cms` package and an example app.

## Layout

- `packages/cms` – the `@acdh-oeaw/cms` library
- `apps/example` – example app consuming the built library (`packages/cms/dist`) via `workspace:*`

## Development

### Prerequisites

- [Bun](https://bun.com) 1.4 or later (CI uses the exact version in `devEngines.packageManager` in `package.json`)

### Setup

```sh
bun install
```

### Scripts

```sh
bun run dev           # build packages/cms, then run the example app in watch mode
bun run build         # build packages/cms to dist (js + d.ts)
bun run test          # bun test
bun run lint:check    # bun lint (lint:fix to apply fixes)
bun run format:check  # bun fmt --check (format:fix to write)
bun run types:check   # bun check --build
bun run validate      # format:check + lint:check + build + types:check + test
```

The [validate workflow](.github/workflows/validate.yml) runs `bun run validate` on every pull request.

## Releases

Versioning and changelogs are managed with [changesets](https://github.com/changesets/changesets).
Only `@acdh-oeaw/cms` is released; the private example app is not versioned.

Changelog entries link to the GitHub commit, PR and author, so `changeset:version` needs a
`GITHUB_TOKEN` (with `read:user` and `repo:status` scopes), either in the environment or in `.env`.

```sh
bun run changeset:add       # describe a change (pick packages + bump type)
bun run changeset:status    # list pending changesets
bun run changeset:version   # apply changesets: bump versions, write CHANGELOG.md, update bun.lock
bun run changeset:publish   # build and publish to npm (uses npm publish under the hood)
```

On every push to `main`, the [release workflow](.github/workflows/release.yml) either opens/updates
a "version packages" pull request (when there are pending changesets), or – once that pull request
is merged – publishes to npm via trusted publishing and creates GitHub releases.
