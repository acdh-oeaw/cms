# An admin UI of your own

The admin UI is built on parts which have no components, so that apps can build another one, e.g. with a different
component library:

| Import                       | Runs           | For                                                                   |
| ---------------------------- | -------------- | --------------------------------------------------------------------- |
| `@acdh-oeaw/cms/admin/pages` | on the server  | the data for each page, and for the navigation                        |
| `@acdh-oeaw/cms/editor`      | in the browser | the state of the editor, uploads, rich text, and a client for the API |

To only change how the admin UI looks, or to add pages to it, see [admin pages of your own](admin-ui.md).

## Pages

`loadDashboard()`, `loadCollection()`, `loadEntry()`, etc. return the title and the serialisable props of a page, or that
it does not exist, or redirects. They include drafts, so without a session, all of them redirect to the sign-in page:

```ts
const page = await loadEntry(cms, session, { collection, id });

if (page.type === "not-found") notFound();
if (page.type === "redirect") redirect(page.location);

page.title;
page.props;
```

Links in the data, and redirects, use the same URLs as the default admin UI, so keep these:

| URL                                            | Function                                 |
| ---------------------------------------------- | ---------------------------------------- |
| `/admin`                                       | `loadDashboard()`                        |
| `/admin/login`                                 | `loadLogin()`                            |
| `/admin/media`, `/admin/media/[id]`            | `loadMediaLibrary()`, `loadMediaEntry()` |
| `/admin/collections/[collection]`              | `loadCollection()`                       |
| `/admin/collections/[collection]/new`          | `loadNewEntry()`                         |
| `/admin/collections/[collection]/entries/[id]` | `loadEntry()`                            |
| `/admin/singletons/[singleton]`                | `loadSingleton()`                        |

- In Next.js, write the pages in `app/(admin)/admin/` yourself, instead of using `createAdminLayout()` and
  `createAdminPage()`. The session is returned by `getSession(cms)`.
- In Astro, set `pages: false` in the options of the integration, and add the pages to `src/pages/admin/`. The session is
  in `Astro.locals.session`.

## Other frameworks

The package has adapters for Astro and Next.js. [The example app for Nuxt](https://github.com/acdh-oeaw/cms/tree/main/apps/example-nuxt)
shows how to connect the CMS to another framework:

- Route `/api/cms/**`, `/api/webhooks/**`, and `/media/**` to `createApiHandler(cms)`.
- Check the session with `cms.getAuth().getSession(cookies)`: for all pages below `/admin`, and wherever drafts are read
  with `cms.createPreviewReader()`.
- To use the default admin UI, load a page with the functions above, and render it with React in the browser: views from
  `@acdh-oeaw/cms/admin/views`, `AdminNavigation` from `@acdh-oeaw/cms/admin/components/admin-navigation`, and `EntryEditor`
  from `@acdh-oeaw/cms/admin/components/entry-editor`, with the stylesheet `@acdh-oeaw/cms/admin/admin.css`. Do not load the
  styles of the site on these pages.
- To cache pages, keep the tags passed to `onRead` of `cms.createReader()` with each page, and pass a function to the handler
  as `invalidate` which removes the pages with the given tags. Never cache drafts, or pages which depend on the session.
- Render rich text with `getTableRows()`, `getLinkHref()`, and `isTextNode()` from `@acdh-oeaw/cms/schema`.
- To allow the sign-in for local development, set `globalThis.__ACDH_CMS_DEV__` to `true`, **in the development server
  only**: it lets anyone in.

## Editor

`useEntryEditor()` keeps track of what is edited, validates it, saves and publishes it, and merges changes of others:

```tsx
"use client";

import type { EditorProps } from "@acdh-oeaw/cms/admin/pages";
import { useEntryEditor } from "@acdh-oeaw/cms/editor";

import { config } from "./config.ts";

const messages: Record<string, string> = {
	"invalid-fields": "Bitte korrigieren Sie die markierten Felder.",
	unknown: "Der Entwurf konnte nicht gespeichert werden.",
};

export function Editor(props: EditorProps) {
	const editor = useEntryEditor({ ...props, config });

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void editor.run("save");
			}}
		>
			<input
				aria-label="Name"
				value={String(editor.getValue(["name"]) ?? "")}
				onChange={(event) => {
					editor.setValue(["name"], event.target.value);
				}}
			/>
			<button>Save draft</button>
			{editor.status.type === "error" && (
				<p role="alert">{messages[editor.status.error.code] ?? messages.unknown}</p>
			)}
		</form>
	);
}
```

- Only render it in the browser: with `client:only="react"` in Astro, and `dynamic()` with `ssr: false` in Next.js.
- Render inputs from `editor.descriptor.fields`, by the `kind` of each field. Translated fields are in
  `editor.descriptor.translatedFields`, and their values below `["translations", editor.locale]`.
- Show `editor.issues` once `editor.showIssues` is set.
- Fields which keep their own state, like rich text editors, need `editor.version`, and the locale, in their `key`.
- Ask for confirmation before `editor.run("delete")`, or `"discard"`. The hook does not.

For rich text fields, pass `createRichTextExtensions()` to `useEditor()` of `@tiptap/react`, so that only what the field
allows can be entered. `useMediaUploads()` uploads files, and `createEntryClient()` calls the API without the hook.

## Texts

None of these return texts to show, so that the admin UI can be in any language. Instead, they return codes, with values,
and TypeScript knows all of them:

| Code                                        | For example                                                  |
| ------------------------------------------- | ------------------------------------------------------------ |
| `page.title`                                | `{ page: "new-entry", label: "News" }`                       |
| `page` of an item in the navigation         | `"media"`, instead of a `label`                              |
| `editor.status`                             | `{ type: "done", result: { action: "publish", at } }`        |
| `editor.issues`, and `editor.idIssues`      | `{ code: "max-length", max: 300 }`                           |
| `error` of the editor, uploads, and the API | `{ code: "file-too-large", maxSize: 20971520, status: 422 }` |

Labels, descriptions, and the messages of validations in the config are shown as they are. Issues with these messages have
the code `custom`. Validations without a message, e.g. `v.minLength(1)`, have a code of their own.
