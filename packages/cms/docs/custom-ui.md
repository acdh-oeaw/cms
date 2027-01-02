# An admin UI of your own

The admin UI is built on parts which have no components, and do not depend on a UI framework, so that apps can build
another one, with a different component library, or framework:

| Import                            | Runs           | For                                                                   |
| --------------------------------- | -------------- | --------------------------------------------------------------------- |
| `@acdh-oeaw/cms/admin/pages`      | on the server  | the data for each page, and for the navigation                        |
| `@acdh-oeaw/cms/editor`           | in the browser | the state of the editor, uploads, rich text, and a client for the API |
| `@acdh-oeaw/cms/admin/entry-list` | anywhere       | the list of a collection, with its search, and filter                 |
| `@acdh-oeaw/cms/admin/messages`   | anywhere       | the English texts for titles, errors, statuses, and validation issues |
| `@acdh-oeaw/cms/react`            | in the browser | hooks for the state of the editor, comments, history, and uploads     |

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

The package has adapters for Astro, Next.js, and [Nuxt](nuxt.md). To connect the CMS to another framework, see
[frameworks](layers.md#frameworks), and [the source of the module for Nuxt](https://github.com/acdh-oeaw/cms/tree/main/packages/cms/src/nuxt),
which is the smallest adapter:

- Route `/api/cms/**`, `/api/webhooks/**`, and `/media/**` to `createApiHandler(cms)`.
- Check the session with `cms.getAuth().getSession(cookies)`: for all pages below `/admin`, and wherever drafts are read
  with `cms.createPreviewReader()`.
- To use the default admin UI, load a page with the functions above, and render it with React in the browser: views from
  `@acdh-oeaw/cms/admin/views`, `AdminNavigation` from `@acdh-oeaw/cms/admin/components/admin-navigation`, and `EntryEditor`
  from `@acdh-oeaw/cms/admin/components/entry-editor`, with the stylesheet `@acdh-oeaw/cms/admin/admin.css`. Do not load the
  styles of the site on these pages. [The admin UI for Nuxt](https://github.com/acdh-oeaw/cms/tree/main/packages/cms/src/nuxt/admin)
  is made with Vue instead.
- To cache pages, keep the tags passed to `onRead` of `cms.createReader()` with each page, and pass a function to the handler
  as `invalidate` which removes the pages with the given tags. Never cache drafts, or pages which depend on the session.
- Render rich text with `groupMarks()`, `getListItemContent()`, `getTableRows()`, `getLinkHref()`, and `isTextNode()` from
  `@acdh-oeaw/cms/schema`.
- To allow the sign-in for local development, set `globalThis.__ACDH_CMS_DEV__` to `true`, **in the development server
  only**: it lets anyone in.

## Lists

`getEntryList(props, filter)` returns what to show for the props of `loadCollection()`: the entries which match the filter,
with links, how many there are, and what they can be filtered by. The filter is kept in the URL:

```ts
import { getEntryList, parseEntryFilter, saveEntryFilter } from "@acdh-oeaw/cms/admin/entry-list";

const filter = parseEntryFilter(window.location.search);
const list = getEntryList(page.props, filter);

/** After every change. Waits a little, so cancel it before the next one. */
const cancel = saveEntryFilter({ ...filter, query: "summer" });
```

`getDashboard(props)` from `@acdh-oeaw/cms/admin/dashboard` does the same for the props of `loadDashboard()`.

## Editor

`createEntryEditorStore()` keeps track of what is edited, validates it, saves and publishes it, and merges changes of
others. In React, use it with `useEntryEditor()`:

```tsx
"use client";

import type { EditorProps } from "@acdh-oeaw/cms/admin/pages";
import { useEntryEditor } from "@acdh-oeaw/cms/react";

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
  `getEntryLayout(editor.descriptor)` returns which fields to show in the main area, and which at the side, see `contentField`.
- Show `editor.issues` once `editor.showIssues` is set.
- If `editor.isIncomplete` is set, list `editor.issueFields`: what is left to do before the draft can be published, with labels.
  `editor.isPreviewIncomplete` tells whether this is also why there is no `editor.previewUrl`. `focusField(form, field.path)` moves
  the focus to a field, if its element has the path in `data-field`, and expands the items it is in, if the buttons for this have
  the path of the item in `data-expands`. Before, call `editor.selectLocale(field.locale)` for a field in another language.
- Fields which keep their own state, like rich text editors, need `editor.version`, and the locale, in their `key`.
- `editor.getChanges()` returns how the entry differs from its published version, field by field, with a `type`, e.g. `added`,
  `labels`, a `locale`, and the values `before` and `after`. `diffText()` compares two texts by word, and `diffItems()` two
  lists, or the `content` of two rich texts. `getChanges()` compares any two versions.
- To show values without editing them, e.g. in a list of changes: `getFieldValues()` returns the fields of an object, or a
  section, which have a value, and `getValueText()` the text of one, e.g. the title of an entry it references. `diffRichText()`
  compares two rich texts, and adds where links lead to. `removeLinks()` underlines links instead.
- To translate from another language, show the value at `getTranslationPath(path, editor.compareLocale)` next to a field.
  `getTranslationSources()` returns the languages it can be copied from, with the `path` for `editor.copyField()`.
- `getReviewActions(editor)` returns which actions for reviews to offer: contributors can request one, and editors approve a
  draft, or request changes.
- Comments are separate from the editor: `useComments()`, or `createCommentsStore()`, loads, adds, and resolves them.
  `getCommentFields()` returns what they can be about, with labels.
- If `editor.deployment` is set, show whether published changes are on the site, see [deployments](layers.md#deployments). It is
  `pending`, `ready`, or `failed`.
- If `editor.hasHistory` is set, `useEntryHistory()`, or `createEntryHistoryStore()`, loads the published versions.
  `editor.getRestoreChanges(data)` returns what restoring one would change, and `editor.restore(data)` does so, without saving.
  `editor.getMissingReferences(data)` returns what a version uses, but does not exist anymore.
- For the items of `array`, and `blocks` fields, keep a list of keys next to the value, from `createKeys()`, and change both with
  `addItem()`, `moveKeyedItem()`, `duplicateItem()`, and `removeItem()`. Before showing the items, `syncKeys()` replaces the
  keys if the items were changed elsewhere. `createSection()` returns a new item for `blocks`, and `renewSectionIds()` a copy
  with IDs of its own.
- Collapse long items: `hasCollapsibleItems()` returns whether an `array` has them, those of `blocks` always are, and `getSummary()`,
  or `getSectionSummary()`, what to show instead. `createDefaultValue()` returns the value for a missing translation of a section.
- For entries with translations, see `isTranslatable()` from `@acdh-oeaw/cms/schema`, `getEditorLanguages(editor, locales)` returns
  what to show in a menu to switch the language, e.g. which ones are incomplete.
- Ask for confirmation before `editor.run("delete")`, or `"discard"`. The editor does not. `getConfirmationMessage()` from
  `@acdh-oeaw/cms/admin/messages` returns the texts of the default admin UI.

With other frameworks, use the store itself. It has the same functions, `getState()` for everything else, which returns the
same object until something changes, and `subscribe()`. Call `connect()` while the editor is shown, to warn before unsaved
changes are lost, and to save with Ctrl+S. For example in Vue:

```ts
import { createEntryEditorStore } from "@acdh-oeaw/cms/editor";
import { onScopeDispose, shallowRef } from "vue";

export function useEntryEditor(options: Parameters<typeof createEntryEditorStore>[0]) {
	const editor = createEntryEditorStore(options);
	const state = shallowRef(editor.getState());

	onScopeDispose(
		editor.subscribe(() => {
			state.value = editor.getState();
		}),
	);
	onScopeDispose(editor.connect());

	return { editor, state };
}
```

For rich text fields, pass `createRichTextExtensions()` to the editor of tiptap, so that only what the field allows can be
entered. Its second argument renders custom blocks: create the views with tiptap's package for the framework, e.g. with
`ReactNodeViewRenderer()`. The rest works with the editor of any framework:

- `getRichTextToolbar(field)` returns what to show in the toolbar, and `getRichTextToolbarState(editor, field)` what is
  active, or disabled, at the selection: read it again after every `transaction` of the editor. `runRichTextAction()`,
  `setTextStyle()`, `runTableAction()`, and `insertBlock()` do what the buttons say.
- `getLinkDraft(editor)` returns the values for a form to edit a link, and `applyLink()` changes the link, or returns what is
  wrong with them.
- Report `getRichTextValue(editor, field)` with every `update`, and call `setRichTextValue()` when the value was changed by
  something else, e.g. when a block with a rich text field is undone in the editor around it.
- The values of a custom block are the attributes of its node. `getBlockIssues()` returns what is not valid, `setBlockValue()`
  what to pass to `updateAttributes()` when a field changes, and `getBlockText()` what to show for an inline block.
- In Vue, use `toRaw(props.node)` in views of custom blocks: tiptap makes the node reactive, and prosemirror returns e.g. the
  wrong `nodeSize` for that.

Tiptap focuses the editor in the next frame. A popover which closes when it loses focus, e.g. with the form of a new block,
must be opened after that.

`createMediaUploadsStore()` uploads files, with `useMediaUploads()` for React. Files which are in the media library already have
the status `duplicate`: `acceptExisting(index)` uses the existing one, and `uploadAnyway(index)` adds a copy.

`createEntryClient()` calls the API without the store.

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
