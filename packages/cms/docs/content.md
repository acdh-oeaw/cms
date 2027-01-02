# Content

## Schema

```ts
// src/cms/config.ts
import {
	block,
	collection,
	createMediaCollection,
	defineConfig,
	fields,
	optional,
	singleton,
} from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

const callout = block({
	label: "Callout",
	fields: { text: fields.textarea({ label: "Text", validation: [v.minLength(1)] }) },
});

export const config = defineConfig({
	collections: {
		media: createMediaCollection(),
		people: collection({
			label: "People",
			path: "content/people",
			slug: { from: "name" },
			fields: { name: fields.text({ label: "Name", validation: [v.minLength(1)] }) },
		}),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			sort: { field: "publicationDate", direction: "desc" },
			fields: {
				title: fields.text({ label: "Title", validation: [v.minLength(1)] }),
				publicationDate: fields.date({ label: "Publication date" }),
				image: optional(fields.image({ label: "Cover image" })),
				authors: fields.array(fields.reference({ label: "Author", collection: "people" }), {
					label: "Authors",
				}),
				content: fields.richText({
					label: "Content",
					marks: ["bold", "italic", "link"],
					nodes: ["heading", "bulletList", "orderedList"],
					blocks: { callout },
				}),
			},
			preview: (entry) => `/news/${entry.id}`,
		}),
	},
	singletons: {
		home: singleton({
			label: "Home",
			path: "content/home",
			fields: { title: fields.text({ label: "Title" }) },
			preview: () => "/",
		}),
	},
});
```

- A **collection** has many entries, a **singleton** is a single document, e.g. for the home page.
- `path` must be below `content/`, and unique.
- `slug.from` is the field the ID of a new entry is derived from. IDs are part of URLs and paths, consist of lowercase
  letters, digits, and single hyphens, and do not change when the field does. `id.validation` adds rules for new IDs,
  e.g. to reserve some.
- `contentField` is the field an entry mostly consists of, e.g. `contentField: "content"` for articles. The editor shows it
  in the main area, below the field the ID is derived from, and all other fields at the side, or below it on narrow
  screens. It must be a `richText`, or `blocks` field. Without it, all fields are in one column.
- `preview` returns the public URL of an entry. Without it, the admin UI has no links to the site, and
  `getContentPaths()`, e.g. for sitemaps, leaves the entries out.
- `previewPath`, next to `collections`, is where a site with prerendered pages has its previews, see
  [Astro](astro.md#prerendering).

### Fields

| Field                   | Value                         | Notes                                                                                                          |
| ----------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `text`, `textarea`      | `string`                      | May be empty, unless `validation` has `v.minLength(1)`                                                         |
| `url`                   | `string`                      | Absolute, with `https`, `http`, `mailto`, or `tel`. Others, e.g. `javascript:`, are refused                    |
| `email`                 | `string`                      |                                                                                                                |
| `number`                | `number`                      | `integer: true` for whole numbers                                                                              |
| `boolean`               | `boolean`                     |                                                                                                                |
| `date`                  | `string`, e.g. `2026-12-01`   | Not a `Date`. Can be compared as a string                                                                      |
| `datetime`              | `string`, an ISO timestamp    |                                                                                                                |
| `select`, `multiSelect` | one, or an array of `options` |                                                                                                                |
| `reference`             | `string`, the entry's ID      | Resolve it with `entry()`, or `entries()` for an array                                                         |
| `image`                 | `string`, a media entry's ID  | Render it with the `CmsImage` component                                                                        |
| `object`                | an object                     | Takes `fields`                                                                                                 |
| `array(item, params)`   | an array                      | The first argument is the field for items                                                                      |
| `blocks`                | `Array<{ id, type, data }>`   | A list of different `block()`s, e.g. page sections. Switch on `type`                                           |
| `richText`              | a Tiptap document             | Only allows the `marks`, `nodes`, `blocks`, and `inlineBlocks` listed. The level 1 heading is the page's title |

Fields are required, unless wrapped in `optional()`, and then `undefined` when empty. Lists can
stay empty, and are marked as optional in the editor, unless their `validation` has a minimum, e.g. `v.minLength(1)`. `readOnly()` shows a field without
letting editors change it: the API refuses changes too, and only code with the role `system` can make them. All fields take a `label`, and a `description`. `validation` takes additional
[Valibot](https://valibot.dev) actions, applied after the field's own.

Fields of new entries are empty, unless they have a `defaultValue`: a value, or a function which returns one, for all
fields up to `multiSelect` in the table. It also applies to new blocks, and items of lists, and to `optional()` fields.
Existing entries do not change.

```ts
fields.text({ label: "Version", defaultValue: "1.0.0" });
fields.date({ label: "Publication date", defaultValue: "today" });
fields.datetime({ label: "Start", defaultValue: () => new Date().toISOString() });
```

Functions run in the browser, so `"today"` is the current day where the editor is. `readOnly()` fields cannot have it, or a
function, and throw an error: the API only accepts their default in new entries, and compares it with its own.

For links which may also lead to a page of the site itself, use `fields.url({ label: "Link", allowRelative: true })`. It
also accepts paths, e.g. `/about`, and fragments, e.g. `#contact`.

A `richText` field may be empty, unless you add a check with `hasRichTextContent` from `@acdh-oeaw/cms/schema`:

```ts
content: fields.richText({
	label: "Content",
	validation: [v.check(hasRichTextContent, "Must not be empty.")],
}),
```

Like every change to the schema, this also applies to existing content: entries with an empty text can then not be read,
so fill these in first.

Without `nodes` and `blocks`, the editor shows the field like a text input, which grows with its text. Use this for short
texts, e.g. captions, or answers in a quiz. They can still have several paragraphs.

For blocks with formatted text, e.g. a callout with links, add a `richText` field to the block. Its value is passed to the
component of the block, which renders it with `RichText`:

```ts
const callout = block({
	label: "Callout",
	fields: { text: fields.richText({ label: "Text", marks: ["bold", "link"] }) },
});
```

`nodes: ["table"]` adds tables, with an optional header row and column. Cells can have formatted text, links, and inline
blocks, but no lists or blocks, and cannot be merged.

In the editor, blocks are collapsed to their label and first text, or else the title of the first image or entry they
reference. So are the items of `blocks`, and of an `array` of objects with lists or long texts, if there are several.

`inlineBlocks` are blocks within a line of text, e.g. a button or a footnote. They are defined like `blocks`, and passed to
`RichText` the same way, so the names must be unique across both. In the editor, they are shown as a button with their first
text, which opens the form. Selected text becomes the text of a new inline block, if its first field with text is a `text`, or
`textarea` field. Bold, links, and other marks do not apply to them:

```ts
const button = block({
	label: "Button",
	fields: { label: fields.text({ label: "Label" }), href: fields.text({ label: "Url" }) },
});

const content = fields.richText({ label: "Content", inlineBlocks: { button } });
```

With `linkCollections`, links can lead to entries, and with `media` to files, besides URLs:

```ts
const content = fields.richText({
	label: "Content",
	marks: ["link"],
	linkCollections: ["news", "media"],
});
```

They are stored as `entry:news/hello-world` instead of a URL, so pass the content through `resolveLinks()` of the
[reader](#reading-content) before rendering it, otherwise `RichText` throws an error:

```ts
const value = await content.resolveLinks(entry.data.content);
```

Links can lead to a heading, and are stored as `entry:news/hello-world#introduction` then, see
[headings](#headings-and-a-table-of-contents). The CMS does not check whether there is a heading with this ID.

The path of an entry is its `preview`, in the locale of the reader. Links to entries which do not exist, or are not
translated to the locale, are shown as plain text. Before an entry is deleted, the
admin UI lists the entries which link to it, or reference it. Files which are still used cannot be deleted.

For numbered elements, e.g. footnotes, use `numberBlocks` from `@acdh-oeaw/cms/schema`. It numbers them in reading order, and
returns the content for `RichText`, where their component gets the prop `number`, and a list of them. To number across all
sections of a page, pass these instead of the value of a single field:

```ts
const { value, blocks: footnotes } = numberBlocks(entry.data.content, { footnote });
```

[The Astro example](https://github.com/acdh-oeaw/cms/tree/main/apps/example-astro) has footnotes, with links to the notes
and back.

### Headings, and a table of contents

`addHeadingIds()` adds IDs to headings, which `RichText` renders, and returns the headings for a table of contents, nested
by their level in `children`. Pass all sections of a page to have unique IDs across the page:

```ts
import { addHeadingIds } from "@acdh-oeaw/cms/schema";

const { value, headings } = addHeadingIds(entry.data.content);
// headings: [{ id: "introduction", level: 2, text: "Introduction", children: [] }]
```

The IDs are created from the text of the heading, with the same rules as on GitHub, and by `rehype-slug`. So links to a
heading no longer work after its text was changed.

### Code blocks, links, and headings of your own

`RichText` takes `components` for some nodes, in React, Vue, and Astro, e.g. `components={{ codeBlock: CodeBlock }}`:

| Component   | Props                   |                                                                   |
| ----------- | ----------------------- | ----------------------------------------------------------------- |
| `heading`   | `level`, `id`, children | `id` is only set after `addHeadingIds()`                          |
| `codeBlock` | `code`, `language`      | `language` can be `undefined`                                     |
| `link`      | `href`, children        | e.g. `Link` of Next.js, or `NuxtLink`, for client-side navigation |

Children are passed as the default slot in Vue, and Astro. Without a component, code blocks are rendered as
`<pre><code class="language-js">`, which most libraries for syntax highlighting in the browser understand. To highlight
them on the server in Astro, use its `Code` component:

```astro
---
import type { CodeLanguage } from "astro";
import { Code } from "astro:components";

interface Props {
	code: string;
	language?: string;
}

const { code, language = "text" } = Astro.props;
---

<Code code={code} lang={language as CodeLanguage} />
```

Use `InferEntry` for the types of props:

```ts
import type { InferEntry } from "@acdh-oeaw/cms/schema";

type News = InferEntry<(typeof config)["collections"]["news"]>;
```

### Validating sections

`v.minLength(1)` in the `validation` of `fields.blocks()` requires at least one section. To check the data of sections,
annotate the parameter, because TypeScript cannot infer which blocks there are:

```ts
const hero = block({ label: "Hero", fields: { title: fields.text({ label: "Title" }) } });
const blocks = { hero };

const sections = fields.blocks({
	label: "Sections",
	blocks,
	validation: [
		v.minLength(1),
		v.check((sections: BlocksValue<typeof blocks>) => {
			return sections.every((section) => section.data.title !== "");
		}, "Sections must have a title."),
	],
});
```

## Reading content

In Astro, `content` is `Astro.locals.content`. In Next.js, it is `await getContent()`.

```ts
const news = await content.list("news"); // sorted by `sort`, or by ID
const entry = await content.entry("news", id); // `undefined` if there is none
const authors = await content.entries("people", entry.data.authors); // in the order of the IDs
const home = await content.singleton("home"); // the data itself, or `undefined`
```

Entries are `{ collection, id, data }`. There are no filters or pagination: `list()` returns all entries, so use
`.filter()` and `.slice()`.

All reads of a reader are from the same revision, so create one per request, or per cached function, and never keep it. The
exception is `getContent()` in Next.js, see [there](next.md#reading-content).

To check in a test that all references resolve, `collectReferences(fields, data)`, from `@acdh-oeaw/cms/schema`, finds
them in the data of an entry, including those in nested fields, and rich text. It returns the `collection` and `id` of
each, and the `path` of the field. Images are references to the `media` collection.

## Translations

A site in several languages lists them as `locales`, and the fields to translate as `translatedFields`:

```ts
/** Names of locales are up to the app, and so are the URLs. */
const prefixes = { "en-GB": "en", "de-AT": "de" };

/** So that the `locale` in `preview` is not just a `string`. */
declare module "@acdh-oeaw/cms/schema" {
	interface Register {
		locale: keyof typeof prefixes;
	}
}

export const config = defineConfig({
	locales: { "en-GB": { label: "English" }, "de-AT": { label: "Deutsch" } },
	collections: {
		media: createMediaCollection({ translated: true }), // alternative text, caption, credit, and license
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			fields: { publicationDate: fields.date({ label: "Publication date" }) },
			translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
			preview: ({ id, locale }) => `/${prefixes[locale]}/news/${id}`,
		}),
	},
});
```

- `fields` are stored once, for all languages, e.g. dates, images, and references.
- An entry either is translated to a locale, with all required fields, or it is not. It has the same ID in all languages.
- All languages of an entry share one draft, and are published together, unless you select "Publish only …" in the menu:
  then changes to the other languages stay in the draft. Changes to `fields`, and to the order of sections, are published
  too, since they are for all languages, and new sections are published in all languages. A draft can be saved with a translation which is
  not complete yet, but not published. In previews, the entry is not translated to that language.
- Rich text is translated as a whole, including images in it. So are `blocks` in `translatedFields`: use this if pages may
  have different sections in each language. Otherwise, see [below](#translated-sections).
- Collections without `translatedFields` are the same in all languages. Their `preview` is called for every locale.
- With `Register`, `locales` can only have the registered names. Without it, `locale` is a `string` in `preview`.
- Inputs for translated fields have the `lang` and `dir` of their language, e.g. for spell checking, or right-to-left text.
  They are derived from the name of the locale. If it is not a language tag, set one, e.g.
  `english: { label: "English", lang: "en-GB" }`.
- The first locale is the one new entries start with. It is not a fallback.
- In the admin UI, the language menu in the header of the editor switches the language of all translated fields.
  "Compare with" in the same menu shows another language next to it, to translate from. The menu next to a field copies
  its value from another language. Lists of entries can be shown in one language, to see what is left to translate.

Read content in one locale with `withLocale()`, or, in Next.js, with `getContent({ locale })`:

```ts
const localized = content.withLocale("de-AT"); // throws for unknown locales, so check the one from the URL before

const news = await localized.list("news"); // only what is translated
const all = await localized.list("news", { includeUntranslated: true });

const entry = await localized.entry("news", id);

if (entry == null) {
	// does not exist, in any language
} else if (!entry.isTranslated) {
	// not translated: `entry.data` only has the `fields`, and `entry.locales` the languages there are
} else {
	entry.data.title; // plain values
	entry.locales; // e.g. for `hreflang` links, and a language switcher
}
```

- `entries()`, e.g. for references, leaves out what is not translated too, unless called with `{ includeUntranslated: true }`.
- `singleton()` returns `{ isTranslated, locales, data }`, instead of the data itself.
- Without a locale, entries are returned as stored, with all `translations`.
- `CmsImage` needs a `locale` if the media collection is `translated`, or an `alt` text. Without a translation, the
  alternative text is empty.
- `getContentPaths()` returns the paths in all languages, e.g. for
  [a sitemap](https://github.com/acdh-oeaw/cms/tree/main/apps/example-next/src/app/sitemap.ts). If the pages have no
  `hreflang` links, or headers, these can be in the sitemap instead: `getContentAlternates()` returns one object per entry,
  with its paths by locale.
- For search, add a document for each locale, with its `locale`, and an ID which includes it. Then search with the
  `locale` of the page.

### Translated sections

To have the same sections in all languages, keep the `blocks` field in `fields`, and give the blocks `translatedFields`:

```ts
const hero = block({
	label: "Hero",
	fields: { image: fields.image({ label: "Image" }) },
	translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
});

const pages = collection({
	label: "Pages",
	path: "content/pages",
	slug: { from: "title" },
	fields: { sections: fields.blocks({ label: "Sections", blocks: { hero } }) },
	translatedFields: { title: fields.text({ label: "Title" }) },
});
```

Sections, their order, and images are then stored once. With `withLocale()`, they have plain values, e.g.
`section.data.image`, and `section.data.title`. If an entry is not translated, its sections are returned as stored.

- An entry with such blocks needs `translatedFields` too, which may be empty: they tell which languages it has. Every
  section has to be translated to all of these.
- Not available for blocks in rich text, or in `translatedFields`, which are translated as a whole already.

## Files

Each entry is a directory with an `index.json`: `content/news/hello-world/index.json`, or `content/home/index.json` for a
singleton. Files of media entries are stored next to it, unless they are in an object storage. The JSON is the value of
the fields, without the ID:

```json
{
	"title": "Hello world",
	"publicationDate": "2026-12-01",
	"authors": ["jane-doe"],
	"content": {
		"type": "doc",
		"content": [
			{ "type": "paragraph", "content": [{ "type": "text", "text": "Welcome." }] },
			{ "type": "callout", "attrs": { "text": "The values of a rich text block are in attrs." } }
		]
	}
}
```

It is fine to create or change these files by hand, or with a script. Leave out empty optional fields, instead of setting
them to `null`. Add images in the admin UI, since their entries record details of the file.

Drafts can be incomplete, e.g. without a title. They have to be valid to be published, or reviewed. Until then, previews
show the published version, if there is one.

If two people edit the same version of an entry, e.g. in different languages, the changes of the second one are added to
those of the first one when they save a draft. Only if both changed the same field, one of them has to reload. The items
of `array` fields, and the paragraphs of rich text, are not merged separately.

### Reviews

Whoever cannot publish can request a review of a draft. An editor then approves it, or requests changes, with a note which
is shown above the draft. The review is part of the draft, and has one of these statuses:

| Status              | Until                                                                  |
| ------------------- | ---------------------------------------------------------------------- |
| `requested`         | an editor decides                                                      |
| `changes-requested` | a review is requested again, also while the draft is changed           |
| `approved`          | the content of the draft changes. The status is `requested` again then |

"Show changes" in the editor compares an entry with its published version: which words, paragraphs, and sections were
added, removed, or moved, in each language.

An approval is information for editors, not a requirement: they can publish drafts without one, and contributors cannot
publish with one. The review goes away when the draft is published, or discarded.

### Comments

Everyone who can sign in can comment on an entry: on all of it, on a field in one language, or on a section. Comments can be
resolved, and reopened, by everyone, and deleted by whoever wrote them, and by editors.

Comments are not part of a draft. They stay when it is published, or discarded, and are only deleted with the entry. They
are not on the site, but in the repository, **where everyone who can read it can read them**, with the name and email
address of who wrote them. Deleted ones remain in its history.

### History

"History" in the menu of the editor lists the published versions of an entry, with who published them, and shows what
restoring one would change. A restored version replaces what is in the editor, and is not saved, or published, until you do
so. Fields which cannot be edited keep their published value.

Entries only store the IDs of images, and of other entries. So a restored version shows their current content, and leaves out
those which do not exist anymore. The admin UI warns about these.

This needs GitHub storage, or another one with a history. Filesystem storage has none. Versions start when the file of the entry
got its current path. Drafts are not listed, and neither are deleted entries: restore these with Git.

### Branches

Published content is on the `main` branch. With GitHub storage, drafts are on branches of their own: do not merge or
delete these by hand. The same goes for `cms/comments`, which has the comments of all entries, and is never merged: exclude it
from anything which cleans up old branches. Both start with `cms/`, or the `branchPrefix` option of the storage. With filesystem storage, drafts and comments are in `.cms/`, which should be ignored by Git.

Each item of `blocks` has an `id`, by which it is recognized after it was moved, or edited, and which can be used e.g. as
`key` in React. It is optional in files written by hand: until the entry is saved in the admin UI, the item is numbered,
e.g. `section-1`. If you add one, it has to be unique in the entry.

Translated fields are nested by locale: `{ "publicationDate": "2026-12-01", "translations": { "de-AT": { "title": "…" } } }`.
The same goes for the `data` of blocks with translated fields.

## Changing the schema

Existing content is validated with the new schema, so every entry must match it when the change is deployed:

- Safe: adding a collection, or an `optional()` field, or making a field optional.
- Needs changes to existing files, in the same commit: adding a required field, renaming or removing options of a
  `select`, renaming a block, stricter `validation`, and changing a field's type.
- Renaming a field: rename it in all files. Otherwise, the old value is ignored, and lost with the next edit.
- Moving a field to `translatedFields`: move its value to `translations.<locale>` in all files, see below.
- Adding a locale is safe. When one is removed, or renamed, its translations are ignored, and lost with the next edit.
- Renaming a collection's `path`: move the directory. Changing only its name in the config needs no changes to files, but
  to `reference` fields, and code.

Existing drafts need the same changes, so publish or discard them before.

### Checking content

This checks all files in `content/` against the config, e.g. before deploying a change to the schema, or on every pull
request:

```sh
bunx --bun acdh-cms check-content
```

```
content/news/hello-world/index.json
  error    translations.en-GB.title: Required.
  warning  authors[0]: There is no entry "jane-doe" in People.

Checked 12 entries: 1 error, 1 warning.
```

- An error takes down the pages which read the entry, or hides it. The command then fails, i.e. exits with 1.
- Warnings are for references, and links, to entries which do not exist, and for values which are not in the schema, e.g. of
  a field which was renamed. Add `--strict` to fail for these too.
- `--config` is the module which exports the `config`, `src/cms/config.ts` by default. `--root` is the directory which has
  `content/`, e.g. a checkout of another repository.
- Drafts are not checked.

To check the content of another storage, or to use the result in code, call `checkContent({ config, storage })` from
`@acdh-oeaw/cms`.

### Translating existing content

To translate a collection with existing content, run a script like this once, and commit the result with the new config:

```ts
import { Glob } from "bun";

const locale = "en-GB"; // the language of the existing content
const translatedFields = ["title", "content"];

for await (const path of new Glob("content/news/*/index.json").scan()) {
	const data = await Bun.file(path).json();

	if (data.translations != null) {
		continue;
	}

	const translation = {};

	for (const name of translatedFields) {
		if (data[name] !== undefined) {
			translation[name] = data[name];
			delete data[name];
		}
	}

	data.translations = { [locale]: translation };

	await Bun.write(path, `${JSON.stringify(data, null, "\t")}\n`);
}
```
