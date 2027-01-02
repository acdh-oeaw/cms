# Layers

`createCms()` takes an implementation for each layer. All interfaces are exported from `@acdh-oeaw/cms`.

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
	/** The public URL. The callback for GitHub is `<baseUrl>/api/cms/auth/callback`. */
	baseUrl: "https://www.example.org",
	storage: createGitHubStorage({ client }),
	/** A function, so that a mistake here breaks the admin UI, but not the public site. */
	auth: () => ({
		provider: createGitHubAuthProvider({
			clientId: process.env.GITHUB_CLIENT_ID!,
			clientSecret: process.env.GITHUB_CLIENT_SECRET!,
		}),
		authorizer: createAllowlistAuthorizer({ editors: ["octocat"] }),
		/** At least 32 characters. Changing it signs everyone out. */
		secret: process.env.SESSION_SECRET!,
	}),
});
```

In Next.js, wrap this in `createSingleton()`, see [Next.js](next.md#setup).

This reads and writes content with a personal access token. In production, use a [GitHub App](#setting-up-github) instead.

| Layer           | Option     | Interface                    | Included                                                            |
| --------------- | ---------- | ---------------------------- | ------------------------------------------------------------------- |
| Content storage | `storage`  | `ContentStorage`             | `./storage/github`, `./storage/filesystem` (for development)        |
| Asset storage   | `assets`   | `AssetStorage`               | `./assets/repository` (default: next to the content), `./assets/s3` |
| Auth            | `auth`     | `AuthProvider`, `Authorizer` | `./auth/github`, `./auth/development`, and authorizers in `./auth`  |
| Images          | `images`   | `ImageService`               | `./images/sharp` (default), `./images/imgproxy`                     |
| Site search     | `search`   | `SearchBackend`              | `./search/memory`, `./search/typesense`                             |
| Webhooks        | `webhooks` | `ContentWebhook`             | `./webhooks/github`, served at `/api/webhooks/<name>`               |

- **Content storage** versions JSON documents and files: named refs point to immutable revisions, and commits detect
  conflicts. `publishedRef` is the one with the published content: `main`, or the `branch` option of the GitHub storage.
  `refPrefix` is optional, and what the refs of drafts, and comments, start with, `cms/` by default.
  Refs and revisions can come from requests, so refuse anything which is not one, e.g. refs with `..` segments. Throw a `RateLimitError` when the backend asks to slow down, so that editors are told when to try again,
  and a `RefNotFoundError` for commits to a ref which does not exist. `listVersions()` is optional: with it, the admin UI has
  a [history](content.md#history), and reading a revision which does not exist has to throw a `RevisionNotFoundError`.
- **Asset storage**: without `assets`, files are stored in the repository, next to their media entry. To store new ones
  elsewhere, see [below](#storing-files-in-s3).
- **Auth** is split in two: a provider establishes who someone is, with a redirect flow, and an authorizer decides on
  every request whether they are a `contributor`, who can save drafts, upload media, and request reviews, or an
  `editor`, who can also decide on [reviews](content.md#reviews), publish, and delete. Mark your own with `developmentOnly` if they let anyone in: these are refused
  outside of the dev server. The role is checked by `cms.drafts` and `cms.getMedia()`, where content is changed, so it
  also applies to e.g. a server action of the app, which passes the session as `actor`. Scripts have no session, and use
  `{ role: "system", identity: { name, email } }`, which may do everything.
- **Who has access** is best listed by ID, i.e. `{ provider: "github", id: "583231" }`, in
  `createAllowlistAuthorizer()`: a login can be renamed, and then be taken by someone else.
- **Webhooks** announce changes which were not made in the admin UI. With GitHub storage, add `createGitHubWebhook()` for
  push events. Otherwise, pages stay outdated after a push, until their cache expires.

## Setting up GitHub

In production, use a single GitHub App, both to access the repository, and to sign in. A separate OAuth app is not needed.

1. Create a GitHub App, with the repository permission "Contents: Read and write".
2. Set its callback URL to `<baseUrl>/api/cms/auth/callback`.
3. GitHub enables the webhook of a new app by default, and asks for a URL. To announce pushes, set it to
   `<baseUrl>/api/webhooks/github`, with a secret, subscribe to the "Push" event, and pass the same secret to
   `createGitHubWebhook()`, along with the storage. Otherwise, disable the webhook.

   ```ts
   import { createGitHubStorage } from "@acdh-oeaw/cms/storage/github";
   import { createGitHubWebhook } from "@acdh-oeaw/cms/webhooks/github";

   /** For the `client`, see below. */
   const storage = createGitHubStorage({ client });

   export const cms = createCms({
   	// ...
   	storage,
   	webhooks: {
   		github: createGitHubWebhook({ storage, secret: process.env.GITHUB_WEBHOOK_SECRET! }),
   	},
   });
   ```

4. Install it on the content repository only.
5. Create a private key in the settings of the app, under "Credentials", "Key pairs". It is downloaded as a `.pem` file, and
   cannot be downloaded again. The app ID is also in these settings, and the installation ID is the number at the end of the
   URL of the installation's settings, i.e. `…/settings/installations/<id>`.
6. Pass the app ID, installation ID, and content of the private key file to `createAppTokenProvider()`, and the client ID,
   and client secret, to `createGitHubAuthProvider()`:

   ```ts
   import { createAppTokenProvider, createGitHubClient } from "@acdh-oeaw/cms/storage/github";

   const client = createGitHubClient({
   	repository: "owner/repo",
   	auth: createAppTokenProvider({
   		appId: process.env.GITHUB_APP_ID!,
   		installationId: process.env.GITHUB_APP_INSTALLATION_ID!,
   		privateKey: process.env.GITHUB_APP_PRIVATE_KEY!,
   	}),
   });
   ```

7. If the published branch is protected, allow the app to bypass the rules which prevent direct pushes, and, if there is
   one, the rule which requires signed commits. Otherwise, publishing fails.

Users do not need to install the app. Signing in only establishes who they are, and the authorizer decides what they may do.
Content is always read, and written, with the app's own token.

Commits are attributed with the user's GitHub `noreply` address by default. With `commitEmail: "primary"`, the app also needs
the account permission "Email addresses: Read-only".

To use the admin UI on a preview deployment, e.g. of a pull request:

- Set `baseUrl` to a URL which stays the same between deployments, e.g. the one of the git branch.
- Add the callback URL for this `baseUrl` to the app, which can have up to 10.
- Set the `branch` of `createGitHubStorage()` to the one of the pull request. Otherwise, publishing commits to `main`.
- Set its `branchPrefix` too, e.g. to `cms-preview/`, which is what the branches with drafts, and comments, start with.
  **Otherwise, the preview shares its drafts with production**, where publishing one commits to `main`, and removes it. Use
  a different prefix for each branch. It must end with a slash, and cannot start with the name of another branch, since Git
  does not allow this.

Drafts, and comments, of a preview are not deleted along with its branch, so delete the branches with its prefix when it is
not needed anymore.

A GitHub App has a single webhook URL, so pushes are not announced to preview deployments. Their pages stay outdated after a
push, until their cache expires.

For development, a fine-grained personal access token with `createStaticTokenProvider()` works as well.

## Search

Pass a backend, and a function which returns everything that can be found on the site:

```ts
import { extractText } from "@acdh-oeaw/cms/search";
import { createMemorySearchBackend } from "@acdh-oeaw/cms/search/memory";

createCms({
	// ...
	search: {
		backend: createMemorySearchBackend(),
		async loadDocuments(reader) {
			const news = await reader.list("news");

			return news.map(({ id, data }) => ({
				id: `news:${id}`,
				type: "news",
				title: data.title,
				text: extractText(config.collections.news.fields, { ...data, title: undefined }),
				url: `/news/${id}`,
			}));
		},
	},
});
```

Then search with `cms.search({ query, page: 1, perPage: 10 })`, with a `query` which is trimmed, and not empty.

- The index is rebuilt as a whole when content is published. Only read content with the `reader` which is passed to
  `loadDocuments()`: everything then comes from the same revision.
- If a rebuild fails, searches use the previous index, and the error is [logged](#logging).
- For content in several languages, see [translations](content.md#translations).
- A backend of your own, i.e. a `SearchBackend`, only needs to replace all documents at once, remember their revision, and
  search them.

## Notifications

`onEvent` is called after something happened which others may want to know about. What to do then is up to the app, e.g. to
send an email, or a message to a chat:

```ts
createCms({
	// ...
	async onEvent(event) {
		if (event.type === "changes-requested" && event.requestedBy.email !== event.actor.email) {
			await sendEmail({
				to: event.requestedBy.email,
				subject: `Changes requested: ${event.label}`,
				text: `${event.note}\n\n${event.url}`,
			});
		}
	},
});
```

| `type`              | Also has                                     |
| ------------------- | -------------------------------------------- |
| `review-requested`  |                                              |
| `review-approved`   | `requestedBy`                                |
| `changes-requested` | `requestedBy`, `note`                        |
| `comment-added`     | `comment`                                    |
| `published`         | `locale`, if only one language was published |
| `deleted`           |                                              |

All have the `target`, its `label`, the `url` where it is edited, and the `actor`, i.e. who did it.

- It is also called for changes by code of the app, with `cms.drafts`, or `cms.comments`, but not for pushes to the
  repository.
- The admin UI does not wait for it, and does not show if it fails. Errors are logged, and there is no second attempt.
- Where a process may stop after the response, use what the platform has for work after it. In Next.js, wrap the work in
  `after()` from `next/server`, before anything else is awaited.
- **With the GitHub sign-in, email addresses are `noreply` addresses by default, which do not receive mail.** Send a message
  to a chat, or look up the address by `event.requestedBy.email`. With `commitEmail: "primary"`, they are real addresses, but
  then these are also in commits, and comments, where everyone who can read the repository can read them.

## Deployments

If a site has to be built, and deployed, to show published changes, e.g. because its pages are prerendered, editors can see
when this is done, or if it failed. Without the option, the admin UI only says "Published". Leave it out if pages are
rendered on demand, or updated by invalidating the cache, since these show changes right away.

For platforms which report commit statuses, like Vercel, pass the name of the status, as shown next to a commit:

```ts
import { createGitHubStatusDeployments } from "@acdh-oeaw/cms/deployments/github";

createCms({
	deployments: createGitHubStatusDeployments({ client, context: "Vercel" }),
	// ...
});
```

For sites which are deployed with GitHub Actions, e.g. to Kubernetes, pass the workflow which is started by a push:

```ts
import { createGitHubActionsDeployments } from "@acdh-oeaw/cms/deployments/github";

createCms({
	deployments: createGitHubActionsDeployments({ client, workflow: "validate.yaml" }),
	// ...
});
```

- The GitHub App, or token, also needs the repository permission "Commit statuses: Read-only", or "Actions: Read-only". Someone
  has to accept a new permission in the settings of the installation.
- The workflow must only succeed once the new version is online, so it has to wait for the rollout, e.g. with `helm --wait`. If
  one workflow calls another, pass the first one, which includes the result of the other. If its checks fail, nothing is
  deployed, so this is shown as failed too.
- Set `branch` if the published branch is not `main`, like for `createGitHubStorage()`.
- The editor asks every few seconds, for up to 30 minutes, in the tab where something was published. It stops after a minute if
  nothing is known about the commit, e.g. because it did not start a deployment.
- For anything else, implement `Deployments`: `getStatus(revision)` returns `pending`, `ready`, or `failed`.

## Logging

Problems which are not shown to anyone in detail, e.g. why a sign-in failed, are logged with `console` - or with Astro's
logger, for requests in Astro. To use your own for all of them, pass an object with two methods as `logger`, e.g. for
pino:

```ts
const logger: Logger = {
	error: (message, error) => log.error({ err: error }, message),
	warn: (message, error) => log.warn({ err: error }, message),
};

createCms({ logger /* ... */ });
```

- Errors which are thrown to the framework, e.g. when a page cannot be rendered, are not logged here too.

## Look out for

- The filesystem storage has no versions, and writes to the working directory. Use it for development only, or with a
  persistent disk and a single instance.
- The memory search backend, and the caches of Astro and Next.js by default, are separate for each instance: with more
  than one, use Typesense, and a shared cache.
- The GitHub storage reuses the list of drafts for `refTtl`, 10 seconds by default. With more than one instance, a draft
  which was saved on another one is listed, and previewed, after that time.
- Do not cache pages with search results.

## Uploads

Uploads are always committed to the published branch, also those of contributors, and also when the entry which uses the
file is still a draft: the media library is shared by all entries. With files in the repository, there are two commits for
each upload, one for the file, and one for its media entry. With files in S3, there is only the second one.

If every commit starts a deployment, you can leave it out for uploads. The CMS serves files without one, and the next
commit deploys them too. Many CI services, e.g. GitHub Actions, skip commits with `[skip ci]` in their message:

```ts
export const config = defineConfig({
	commitMessage({ action, label }) {
		const message = `content: ${action} ${label}`;

		return action === "upload" ? `${message} [skip ci]` : message;
	},
	/* ... */
});
```

## Storing files in S3

`createS3AssetStorage()` takes a `Bun.S3Client`, or any object with the same few methods. Media entries record the name of
the storage which holds their file. If there are files in the repository already, keep that storage too, so that they are
still served:

```ts
const storage = createGitHubStorage({ client });
const bucket = "media";

createCms({
	config,
	storage,
	assets: {
		/** New files go to the first one, unless `uploadTo` names another one, i.e. `s3`, or `repo`. */
		storages: [
			createS3AssetStorage({ client: new Bun.S3Client({ bucket /* ... */ }), bucket }),
			createRepositoryAssetStorage({
				storage,
				path: config.collections.media.path,
				commitMessage: config.commitMessage,
			}),
		],
	},
	/* ... */
});
```

Browsers upload directly to the bucket, which needs a CORS rule for this: allow `PUT`, with a `content-type` header, from
the origin of the site. The URL for an upload is valid for 5 minutes, during which its file can be uploaded again.

## Redirects

If an endpoint of your own redirects to a path from the request, e.g. back to the page with the form, pass it through
`getSafeReturnTo(value, fallback)` from `@acdh-oeaw/cms/auth`. It returns the fallback, `/admin` by default, for
anything but a local path, so that the endpoint is not an open redirect.

## Frameworks

The core - `createCms()`, all layers, and the API - does not depend on a framework. Unlike a layer, a framework adapter is
not passed to `createCms()`, but calls it. One for another framework provides these parts:

- **API**: `createApiHandler(cms)` returns a function which handles all requests below `apiPaths`, and guards itself. It
  gets a standard `Request`, access to cookies and the cache, and optionally a logger, see `RequestContext`, and returns
  a `Response`.
- **Content**: `cms.createReader({ onRead })` calls `onRead` with the tags to add to whatever is cached, and
  `cms.createPreviewReader(drafts)` reads drafts, whose results must never be cached.
- **Admin UI**: pages load their data with the functions in `@acdh-oeaw/cms/admin/pages`, and render it with the React
  components in `@acdh-oeaw/cms/admin/views`, or with [others](custom-ui.md).
