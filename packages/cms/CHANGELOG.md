# @acdh-oeaw/cms

## 0.10.0

### Minor Changes

- [#124](https://github.com/acdh-oeaw/cms/pull/124) [`d785696`](https://github.com/acdh-oeaw/cms/commit/d78569619966c45abdc7da907c064c064be089e5) Thanks [@stefanprobst](https://github.com/stefanprobst)! - send fewer requests to github: the content is not downloaded again after saving or publishing, the list of drafts is reused for `refTtl`, and the dashboard does not read all entries to count them. with several server instances, drafts saved on another one are listed, and previewed, after up to 10 seconds. custom storages which cache `listRefs()` need to support its new `isFresh` option

- [#130](https://github.com/acdh-oeaw/cms/pull/130) [`33c8e1f`](https://github.com/acdh-oeaw/cms/commit/33c8e1f5d557e4828ee98b39cf447b8cf175654b) Thanks [@stefanprobst](https://github.com/stefanprobst)! - keep selected text when inserting a custom block in rich text, which replaced it before. it becomes the text of an inline block, e.g. the label of a button, or stays in front of the block

- [#152](https://github.com/acdh-oeaw/cms/pull/152) [`7aa5da2`](https://github.com/acdh-oeaw/cms/commit/7aa5da24f265ec145176aa92d51a7e5336eb449c) Thanks [@stefanprobst](https://github.com/stefanprobst)! - render rich text with fewer elements: a link with partly formatted text is a single link, instead of several, and items of lists which only have one paragraph are rendered without `<p>`. styles for `li p` may need to be changed. in astro, there are no more spaces around formatted text with `compressHTML: true`

  for custom renderers, there are `groupMarks()` and `getListItemContent()`

- [#160](https://github.com/acdh-oeaw/cms/pull/160) [`cc01834`](https://github.com/acdh-oeaw/cms/commit/cc01834e4362d66f1413709f0e2febf389e918d7) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add a search to the media library, and an optional `label` to media entries, which is shown in the admin ui instead of the file name. files are found by label, file name, alternative text, caption, and credit, also when choosing an image. if you have a page of your own with `MediaGrid` in astro, add `client:load` for the search

- [#123](https://github.com/acdh-oeaw/cms/pull/123) [`9900329`](https://github.com/acdh-oeaw/cms/commit/99003292d8aeb6a4c12028d469a5d3d3c55f6109) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `defaultValue` to all simple fields, as a value or a function, and `"today"` for dates. **breaking:** `optional()` keeps the default value of a field, so remove it from optional `select` fields, where it is not required anymore, to start without a selection. `loadNewEntry()`, and the loader for singletons without content, do not return `initialData` anymore, since the editor creates the default values in the browser: custom editors which read it need to call `defaultValue()` of the collection, or singleton

- [#122](https://github.com/acdh-oeaw/cms/pull/122) [`4815f7e`](https://github.com/acdh-oeaw/cms/commit/4815f7e30d29c6ac178576fee8fadcf426dd3702) Thanks [@stefanprobst](https://github.com/stefanprobst)! - check the session when drafts are read in next.js, and not only in the proxy. **breaking:** `createGetContent()` needs a function which reads and caches published content as its second argument, see `readContent()` and the setup in the docs. remove `"use cache"` from functions which call `getContent()`, or render `CmsImage`: these fail in previews otherwise. pages are still prerendered. reads of published content are cached one by one, so they can be from different revisions while something is published, use `cms.createReader()` where they have to match.

- [#126](https://github.com/acdh-oeaw/cms/pull/126) [`fa65317`](https://github.com/acdh-oeaw/cms/commit/fa653176fe3350f4a55496d9c1b63e8c20735a92) Thanks [@stefanprobst](https://github.com/stefanprobst)! - show whether published changes are on the site, for sites which have to be deployed to show them. turn it on with the new `deployments` option, for vercel with `createGitHubStatusDeployments()`, and for github actions with `createGitHubActionsDeployments()`

- [#125](https://github.com/acdh-oeaw/cms/pull/125) [`bdd123b`](https://github.com/acdh-oeaw/cms/commit/bdd123b0807a4d1c8cd8128c334e9131a1f216cb) Thanks [@stefanprobst](https://github.com/stefanprobst)! - read drafts, and earlier versions, from github without downloading the list of all files for each. a `GitHubClient` of your own, e.g. a wrapper, needs the new `readFiles()`

- [#159](https://github.com/acdh-oeaw/cms/pull/159) [`faa23d9`](https://github.com/acdh-oeaw/cms/commit/faa23d94136d70cb9efdfd6bffded836ede95e00) Thanks [@stefanprobst](https://github.com/stefanprobst)! - detect files which are already in the media library when uploading, and offer to use the existing one. media entries have an optional `hash` of their file, files uploaded before are compared by size first

### Patch Changes

- [#153](https://github.com/acdh-oeaw/cms/pull/153) [`80c48bc`](https://github.com/acdh-oeaw/cms/commit/80c48bc4673637be547bb55d748a65881540d070) Thanks [@stefanprobst](https://github.com/stefanprobst)! - include the full size of images in the `srcset` when their width is between two of the configured ones, accept e.g. `v.minLength(1)` as `validation` for `fields.blocks()`, export `BlocksValue` to annotate callbacks in it, and do not use astro's cache on sites without one, which logged a warning

- [#127](https://github.com/acdh-oeaw/cms/pull/127) [`4c96d2a`](https://github.com/acdh-oeaw/cms/commit/4c96d2a372b756c39860e1357c4f263a4349c003) Thanks [@stefanprobst](https://github.com/stefanprobst)! - fix links to admin pages with `next/link`: next.js no longer starts requests to the content storage which never complete when it prerenders these pages, and the editor shows the latest version of an entry which was opened before

## 0.9.0

### Minor Changes

- [#128](https://github.com/acdh-oeaw/cms/pull/128) [`3c68a50`](https://github.com/acdh-oeaw/cms/commit/3c68a5035383e9db426d95b2acedbe54ce9211c3) Thanks [@stefanprobst](https://github.com/stefanprobst)! - allow nuxt 5, including its prereleases

## 0.8.0

### Minor Changes

- [#118](https://github.com/acdh-oeaw/cms/pull/118) [`d507b4b`](https://github.com/acdh-oeaw/cms/commit/d507b4bd149f4127284bca0ca3c9d09c266a95fa) Thanks [@stefanprobst](https://github.com/stefanprobst)! - make the editor easier to understand: lists which can stay empty are marked as optional, the id of a new entry is below the field it is derived from, and buttons with only an icon have tooltips

- [#119](https://github.com/acdh-oeaw/cms/pull/119) [`c4db847`](https://github.com/acdh-oeaw/cms/commit/c4db84730070a52281f6297cc83a863dd4807e07) Thanks [@stefanprobst](https://github.com/stefanprobst)! - list the fields which are left to do in an incomplete draft, and why there is no preview. selecting one leads to the field. the list is also shown when publishing fails

- [#120](https://github.com/acdh-oeaw/cms/pull/120) [`205c5a4`](https://github.com/acdh-oeaw/cms/commit/205c5a4bc88d96a86ef2d050e48ca754b6bf6407) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `contentField` to collections and singletons: the editor shows this rich text or blocks field in the main area, and all other fields at the side

### Patch Changes

- [#121](https://github.com/acdh-oeaw/cms/pull/121) [`b5abd98`](https://github.com/acdh-oeaw/cms/commit/b5abd983005c3c262f55e57e7e9c058c22388960) Thanks [@stefanprobst](https://github.com/stefanprobst)! - update `@acdh-oeaw/typesense-lib` to 0.3.1. the search index of cms 0.4.0, and earlier, is not deleted anymore when it is replaced, delete its collection yourself

- [#116](https://github.com/acdh-oeaw/cms/pull/116) [`a9178ea`](https://github.com/acdh-oeaw/cms/commit/a9178ea8f5b8ea4fe5788cff60c5beb62ab824d7) Thanks [@stefanprobst](https://github.com/stefanprobst)! - do not download uploaded files from github again to complete the upload, when they are stored in the repository

## 0.7.0

### Minor Changes

- [#112](https://github.com/acdh-oeaw/cms/pull/112) [`c6d96b3`](https://github.com/acdh-oeaw/cms/commit/c6d96b379822b4bb9f97bb6fe461baf6c92b1e2f) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add the option `branchPrefix` to `createGitHubStorage()`, so that deployments which publish to different branches of a repository, e.g. previews of a pull request, do not share their drafts, and comments. other storages can set `refPrefix`

### Patch Changes

- [#114](https://github.com/acdh-oeaw/cms/pull/114) [`0305516`](https://github.com/acdh-oeaw/cms/commit/03055164483e32fa681200306af307e961af2261) Thanks [@stefanprobst](https://github.com/stefanprobst)! - fix the loading spinner, which did not spin while a page was loading, and the horizontal scrollbar of the date picker

## 0.6.0

### Minor Changes

- [#101](https://github.com/acdh-oeaw/cms/pull/101) [`77f852c`](https://github.com/acdh-oeaw/cms/commit/77f852c7e5b18db71a34fa612aa038886bcf04dc) Thanks [@stefanprobst](https://github.com/stefanprobst)! - replace the form of custom blocks, inline blocks, and sections with components of your own, and what is shown while it is closed, e.g. inline blocks in the text, with the option `blocks` of `createEntryEditor()` for next.js, or a module which exports `blocks`, for the option `components` of the integration for astro, and of `cms.admin` for nuxt. they are built with `useBlockForm()`, `<BlockField>`, and `<BlockFields>`, from `@acdh-oeaw/cms/react` and `@acdh-oeaw/cms/admin/components/block-editor`, or `@acdh-oeaw/cms/nuxt/block-editor` for vue. for admin uis of your own, `@acdh-oeaw/cms/editor` exports `createBlockForm()`, the editor for entries has `addMedia()`, and media options have the `url`, `width`, and `height` of the original

- [#99](https://github.com/acdh-oeaw/cms/pull/99) [`8bfea6b`](https://github.com/acdh-oeaw/cms/commit/8bfea6b71286df8c8916a37f6ab828c6e431e32e) Thanks [@stefanprobst](https://github.com/stefanprobst)! - support audio files in the media library: wav, mp3, ogg, and m4a. audio, and video, files are served inline, instead of as a download, and in parts when a browser asks for these, so that they can be played, and seeking works

### Patch Changes

- [#98](https://github.com/acdh-oeaw/cms/pull/98) [`7f0f473`](https://github.com/acdh-oeaw/cms/commit/7f0f4735515bc0a7fe833ee6465991808b9f5f61) Thanks [@stefanprobst](https://github.com/stefanprobst)! - document how to set up a github app, which is enough for both content storage, and the sign-in

- [#99](https://github.com/acdh-oeaw/cms/pull/99) [`8bfea6b`](https://github.com/acdh-oeaw/cms/commit/8bfea6b71286df8c8916a37f6ab828c6e431e32e) Thanks [@stefanprobst](https://github.com/stefanprobst)! - fix serving files from s3 with the client of bun, which failed for all files except resized images

## 0.5.0

### Minor Changes

- [#79](https://github.com/acdh-oeaw/cms/pull/79) [`2984b38`](https://github.com/acdh-oeaw/cms/commit/2984b388d00d81eafdd9df3749816c3b3efc87f1) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: add `@acdh-oeaw/cms/admin/entry-list`, with what the list of a collection shows, and its filter, and export functions for lists of items from `@acdh-oeaw/cms/editor`, e.g. to move, duplicate, and collapse them. the default admin ui uses them too

- [#85](https://github.com/acdh-oeaw/cms/pull/85) [`59b50b7`](https://github.com/acdh-oeaw/cms/commit/59b50b7658623565b658d4dc0a5992fc37f4c82f) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `@acdh-oeaw/cms/editor` exports `getFieldValues()`, `getValueText()`, `diffRichText()`, and `removeLinks()` to show values, and what changed, `@acdh-oeaw/cms/schema` exports `isEqual()`, and `@acdh-oeaw/cms/admin/messages` the texts for changes, earlier versions, and comments

- [#82](https://github.com/acdh-oeaw/cms/pull/82) [`d251515`](https://github.com/acdh-oeaw/cms/commit/d251515c709e62ee1237b4921734e8770c22629b) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `getEditorLanguages()` from `@acdh-oeaw/cms/editor` returns what to show in a menu to switch the language, `@acdh-oeaw/cms/admin/messages` exports the other texts of the editor, e.g. `getConfirmationMessage()`, `@acdh-oeaw/cms/admin/entry-list` exports `getEntryUrl()`, and `@acdh-oeaw/cms/schema` the types of all fields, and `hasTranslations()`

- [#86](https://github.com/acdh-oeaw/cms/pull/86) [`f92d3a4`](https://github.com/acdh-oeaw/cms/commit/f92d3a49fdab2431c78787d10739b2db7221a01f) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `getReviewActions()` from `@acdh-oeaw/cms/editor` returns which actions for reviews to offer

- [#76](https://github.com/acdh-oeaw/cms/pull/76) [`bb54abf`](https://github.com/acdh-oeaw/cms/commit/bb54abfed0568bb0154bce47db74dadb4b539588) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add the command `acdh-cms check-content`, which checks all content files against the config, e.g. in ci after a change to the schema: for invalid entries, references to entries which do not exist, and values which are not in the schema. `checkContent()` does the same for any storage

- [#66](https://github.com/acdh-oeaw/cms/pull/66) [`6087e2a`](https://github.com/acdh-oeaw/cms/commit/6087e2adafe77ff5ce0c2e9ff9255d894eb2fc4d) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add the option `onEvent` to `createCms()`, which is called after a review was requested, approved, or sent back, a comment was added, or an entry was published, or deleted, e.g. to send notifications

- [#63](https://github.com/acdh-oeaw/cms/pull/63) [`a189d86`](https://github.com/acdh-oeaw/cms/commit/a189d8640a85f9e3ba64a67fbedf33ca5e75e219) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add comments on entries, their fields, and sections. they can be resolved, and stay when a draft is published. they are stored on the branch `cms/comments`, which must not be deleted, and are readable for everyone who can read the repository. for admin uis of your own, there are `useComments()`, and `createCommentsStore()`. a custom `commitMessage` is also called with the action `comment`

- [#73](https://github.com/acdh-oeaw/cms/pull/73) [`27a4558`](https://github.com/acdh-oeaw/cms/commit/27a4558bb8b37d0e99ddca4efed1ced5bbf5fa09) Thanks [@stefanprobst](https://github.com/stefanprobst)! - search the list of entries by title, or id, and filter it, e.g. by unpublished changes, or missing translations. the filter is kept in the url. if you render `CollectionView` in an astro page of your own, add `client:load`

- [#78](https://github.com/acdh-oeaw/cms/pull/78) [`bfe0e47`](https://github.com/acdh-oeaw/cms/commit/bfe0e47b57aabda10464be3be2790c752f000459) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add a module for nuxt, `@acdh-oeaw/cms/nuxt`: it handles requests to the api, guards the admin ui, and previews, allows the sign-in for local development, and can keep rendered pages in memory until their content changes. the option `admin` adds the pages of the admin ui, which are made with vue, `@acdh-oeaw/cms/nuxt/admin-layout` has their layout for pages of the app itself, and `@acdh-oeaw/cms/nuxt/rich-text` renders rich text. nuxt has to use nitro 3

- [#95](https://github.com/acdh-oeaw/cms/pull/95) [`5865163`](https://github.com/acdh-oeaw/cms/commit/5865163017dd3910a20d211003074018758ece78) Thanks [@stefanprobst](https://github.com/stefanprobst)! - use `@acdh-oeaw/typesense-lib` for the search with typesense, which is tested with typesense 30. searches are retried when the server is not available, and an existing index is kept. the index is built again once after updating. breaking: the api key also needs to list collections, `TypesenseError` is not exported anymore, handle the errors of `@acdh-oeaw/typesense-lib` instead, and a `fetch` of your own is also called with strings

- [#92](https://github.com/acdh-oeaw/cms/pull/92) [`ab30877`](https://github.com/acdh-oeaw/cms/commit/ab30877480f0750007b54ad8fd6e80428ea0678f) Thanks [@stefanprobst](https://github.com/stefanprobst)! - breaking: the packages which only the admin ui in react needs are optional peer dependencies, so that other apps do not install them. sites with next.js or astro have to add them: `bun add @tiptap/react lucide-react react-aria-components`

- [#80](https://github.com/acdh-oeaw/cms/pull/80) [`6b7240e`](https://github.com/acdh-oeaw/cms/commit/6b7240e21d841c2337f70213a4595f83a07bc80b) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: export what the toolbar, and the form for links, of rich text fields do from `@acdh-oeaw/cms/editor`, e.g. `getRichTextToolbarState()`, `runRichTextAction()`, and `applyLink()`, for the editor of tiptap in any framework. the default admin ui uses them too. `@acdh-oeaw/cms/schema` exports the types `Block`, and `RichTextField`

- [#62](https://github.com/acdh-oeaw/cms/pull/62) [`cbfc32d`](https://github.com/acdh-oeaw/cms/commit/cbfc32d5f20d8fbc0ec62892575c77ede4b39662) Thanks [@stefanprobst](https://github.com/stefanprobst)! - show what changed in an entry since it was published, by field, language, and section. for admin uis of your own, the editor has `getChanges()`, and `@acdh-oeaw/cms/editor` exports `getChanges()`, `diffText()`, and `diffItems()`

- [#60](https://github.com/acdh-oeaw/cms/pull/60) [`2a0a86d`](https://github.com/acdh-oeaw/cms/commit/2a0a86d71f6b47ff431372a76355cd2a6c5d1b0f) Thanks [@stefanprobst](https://github.com/stefanprobst)! - editors can approve drafts, or request changes with a note, when a review was requested. an approval ends when the draft changes

  breaking, for admin uis of your own: the editor, and its props, have a `review` with a `status`, instead of `isReviewRequested`, and `review` of the drafts returned by `loadDashboard()` is also set when changes were requested. `cms.drafts.getReview()` replaces `getReviewRequest()`, and the type `Review` replaces `ReviewRequest`. a `commitMessage` of your own is also called with the actions `approve`, and `request-changes`

- [#59](https://github.com/acdh-oeaw/cms/pull/59) [`310a3bb`](https://github.com/acdh-oeaw/cms/commit/310a3bb62d7f0a35d38d5958abd1775de29288c9) Thanks [@stefanprobst](https://github.com/stefanprobst)! - publish a draft as it was saved, without sending its data, and include the `target` and `revision` of drafts in `loadDashboard()`, so that admin pages of the app can change drafts from a list, e.g. on a board

- [#90](https://github.com/acdh-oeaw/cms/pull/90) [`cc71a57`](https://github.com/acdh-oeaw/cms/commit/cc71a57a6dcf5b6c69e7f904ef924db6b87deaf7) Thanks [@stefanprobst](https://github.com/stefanprobst)! - support astro sites without a server: with `static: true` in the options of the integration, builds need no adapter, have no admin ui, and include the files, and resized images, which pages use. the admin ui is still part of `astro dev`

- [#81](https://github.com/acdh-oeaw/cms/pull/81) [`ca46ae3`](https://github.com/acdh-oeaw/cms/commit/ca46ae385f95b81634bb2fba5eda06c32b9dc3e6) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `getDashboard()` from `@acdh-oeaw/cms/admin/dashboard` returns what the dashboard shows, and `@acdh-oeaw/cms/admin/messages` exports `getEntryListDescription()`, `getInvalidEntryLabel()`, and `getInitials()`

- [#83](https://github.com/acdh-oeaw/cms/pull/83) [`5507cc4`](https://github.com/acdh-oeaw/cms/commit/5507cc445d789b408b38637e5fef47b63ff02da9) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `@acdh-oeaw/cms/editor` exports `hasCollapsibleItems()`, and `createDefaultValue()`, and `@acdh-oeaw/cms/admin/messages` the labels, and messages for lists, and sections

- [#69](https://github.com/acdh-oeaw/cms/pull/69) [`240804b`](https://github.com/acdh-oeaw/cms/commit/240804bc226635e641800495338d1dfd89a2b74a) Thanks [@stefanprobst](https://github.com/stefanprobst)! - support previews for sites whose public pages are prerendered, e.g. with astro: set `previewPath` in the config, and the admin ui links to pages below it, which the site renders on demand

- [#84](https://github.com/acdh-oeaw/cms/pull/84) [`d09ada5`](https://github.com/acdh-oeaw/cms/commit/d09ada582a65debab2e81f33fb0aa5eefbb40a7b) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `@acdh-oeaw/cms/editor` exports `getIn()`, `getBlockAttributes()`, `getBlockIssues()`, `getBlockText()`, and `setBlockValue()` for custom blocks in rich text, `hasHeadings()` for links, and `filterImages()`, and `getContentTypeLabel()` for media, and `@acdh-oeaw/cms/admin/messages` the texts for images, and uploads

- [#65](https://github.com/acdh-oeaw/cms/pull/65) [`b4582a7`](https://github.com/acdh-oeaw/cms/commit/b4582a7d4f1a26a5cc00a88f35d9cdfb6336ee67) Thanks [@stefanprobst](https://github.com/stefanprobst)! - list the published versions of an entry, compare them, and restore one in the editor. this needs a storage with a history, like github storage: storages of your own can implement the optional `listVersions()`. for admin uis of your own, there are `useEntryHistory()`, and `createEntryHistoryStore()`, and the editor has `hasHistory`, `getRestoreChanges()`, `getMissingReferences()`, and `restore()`. reference fields say so if the selected entry is missing. if you create the props of the editor yourself, set `hasHistory`

- [#87](https://github.com/acdh-oeaw/cms/pull/87) [`0a6f275`](https://github.com/acdh-oeaw/cms/commit/0a6f275392aa5def10ce989f5adabf3fe1b6781c) Thanks [@stefanprobst](https://github.com/stefanprobst)! - for admin uis of your own: `@acdh-oeaw/cms/editor` exports `getTranslationSources()`, `getTranslationPath()`, and `isEmptyValue()` to copy fields from another language, and to compare them

### Patch Changes

- [#88](https://github.com/acdh-oeaw/cms/pull/88) [`dbbcf2a`](https://github.com/acdh-oeaw/cms/commit/dbbcf2a4c50f7bd7ba8862642894120c0abf36c1) Thanks [@stefanprobst](https://github.com/stefanprobst)! - new entries no longer replace an entry which already has the same id, e.g. because of the same title. saving, or publishing, them fails instead

  admin uis of your own, which create entries with `createEntryClient()`, or `cms.drafts`, have to pass `isNew` for this. the editor does so already

- [#89](https://github.com/acdh-oeaw/cms/pull/89) [`0e609e7`](https://github.com/acdh-oeaw/cms/commit/0e609e7c3720c17fb714560e1ac0a57e1a6a5c9d) Thanks [@stefanprobst](https://github.com/stefanprobst)! - uploading several files to the media library no longer hides which ones were rejected, by reloading the page

- [#77](https://github.com/acdh-oeaw/cms/pull/77) [`fe01cb3`](https://github.com/acdh-oeaw/cms/commit/fe01cb303724e032951f2d58aeb937b1f47b8b35) Thanks [@stefanprobst](https://github.com/stefanprobst)! - `withCms()` no longer calls getters in `compiler.define`, so that values which are only read when bundling, e.g. validated environment variables, are not needed for `next typegen`

- [#83](https://github.com/acdh-oeaw/cms/pull/83) [`5507cc4`](https://github.com/acdh-oeaw/cms/commit/5507cc445d789b408b38637e5fef47b63ff02da9) Thanks [@stefanprobst](https://github.com/stefanprobst)! - fix messages for invalid fields in nuxt when valibot is installed more than once

## 0.4.0

### Minor Changes

- [#51](https://github.com/acdh-oeaw/cms/pull/51) [`115bfa4`](https://github.com/acdh-oeaw/cms/commit/115bfa4201bc36e88ef7cd6cbf7b5bb0dd02ffe6) Thanks [@stefanprobst](https://github.com/stefanprobst)! - return codes instead of english messages from the api, and for issues, so that an admin ui can be in any language

- [#54](https://github.com/acdh-oeaw/cms/pull/54) [`6326872`](https://github.com/acdh-oeaw/cms/commit/6326872a14dd8b3cc6b0d886b92471f915fe2868) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add a `branch` option to `createGitHubStorage()`. storages have a `publishedRef`, which replaces the export of the same name, `recordPush()` replaces `setRevision()` of the github storage, and usages have a `target` instead of a `href`, see `getEntryUrl()`

- [#52](https://github.com/acdh-oeaw/cms/pull/52) [`a6d542b`](https://github.com/acdh-oeaw/cms/commit/a6d542b0716a253fae81ac2ff87aa24e7acea79f) Thanks [@stefanprobst](https://github.com/stefanprobst)! - check the role where content is changed, and the session where admin pages are loaded: `cms.drafts` and `cms.getMedia()` expect an `actor`, e.g. the session, instead of an `author`

- [#53](https://github.com/acdh-oeaw/cms/pull/53) [`68c5a59`](https://github.com/acdh-oeaw/cms/commit/68c5a59102660056e3f9b4ce70cf2fd842163a4b) Thanks [@stefanprobst](https://github.com/stefanprobst)! - export the views, and english texts, of the admin ui, to change a single page of it

- [#56](https://github.com/acdh-oeaw/cms/pull/56) [`5a8bc75`](https://github.com/acdh-oeaw/cms/commit/5a8bc7594e4228816aed71070ff7130e6ec9a683) Thanks [@stefanprobst](https://github.com/stefanprobst)! - the state of the editor, and of uploads, does not depend on react anymore: use `createEntryEditorStore()` and `createMediaUploadsStore()` from `@acdh-oeaw/cms/editor` with any framework, or the hooks from `@acdh-oeaw/cms/react`

- [#54](https://github.com/acdh-oeaw/cms/pull/54) [`6326872`](https://github.com/acdh-oeaw/cms/commit/6326872a14dd8b3cc6b0d886b92471f915fe2868) Thanks [@stefanprobst](https://github.com/stefanprobst)! - security: refuse changes to `readOnly()` fields in the api, except for the role `system`, bind uploads to what was announced, and only accept safe schemes in `url` fields, which accept paths too with `allowRelative`. github users are checked by id, and `createAllowlistAuthorizer()` accepts ids too. to complete an upload, pass its `token` to `cms.getMedia().complete()`

- [#55](https://github.com/acdh-oeaw/cms/pull/55) [`44a6645`](https://github.com/acdh-oeaw/cms/commit/44a6645e0453dfdc0fdc490638f5852acb80e85a) Thanks [@stefanprobst](https://github.com/stefanprobst)! - export what is needed to use the admin ui with other frameworks: `EntryEditor`, `AdminNavigation`, and `admin.css`, and `getTableRows()` and `getLinkHref()` for rendering rich text

- [#49](https://github.com/acdh-oeaw/cms/pull/49) [`a31e239`](https://github.com/acdh-oeaw/cms/commit/a31e2397ece0e9095f92d4a5ac36ba3654f7f1e5) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `@acdh-oeaw/cms/admin/pages` and `@acdh-oeaw/cms/editor`, to build an admin ui with other components

### Patch Changes

- [#54](https://github.com/acdh-oeaw/cms/pull/54) [`a3c61fe`](https://github.com/acdh-oeaw/cms/commit/a3c61fefd292e60be451420cc00f2d2e7e2d2eae) Thanks [@stefanprobst](https://github.com/stefanprobst)! - security: validate ids when drafts are discarded, or a review is withdrawn. contributors could delete any branch the github token has access to

- [#54](https://github.com/acdh-oeaw/cms/pull/54) [`6326872`](https://github.com/acdh-oeaw/cms/commit/6326872a14dd8b3cc6b0d886b92471f915fe2868) Thanks [@stefanprobst](https://github.com/stefanprobst)! - cache files from the github storage, limit how many images wait to be resized, add timeouts for requests to github, ignore outdated push webhooks, and keep searching while the storage is down

## 0.3.1

### Patch Changes

- [#46](https://github.com/acdh-oeaw/cms/pull/46) [`c0189c3`](https://github.com/acdh-oeaw/cms/commit/c0189c3c7ef16be2c9b2d683f4ee4541503674fd) Thanks [@stefanprobst](https://github.com/stefanprobst)! - label the drop zone of the media library in english, independent of the browser's language

## 0.3.0

### Minor Changes

- [#29](https://github.com/acdh-oeaw/cms/pull/29) [`4891b2f`](https://github.com/acdh-oeaw/cms/commit/4891b2fc5e14f090e16bd63edd7376ca384cc3ea) Thanks [@stefanprobst](https://github.com/stefanprobst)! - list where an entry is used before it is deleted in the admin ui

- [#26](https://github.com/acdh-oeaw/cms/pull/26) [`0cc4bad`](https://github.com/acdh-oeaw/cms/commit/0cc4bad53ebdd45e3cc20a5df1e601de72127862) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `inlineBlocks` to rich text fields, for custom elements within a line of text, e.g. buttons or footnotes

- [#34](https://github.com/acdh-oeaw/cms/pull/34) [`11f826d`](https://github.com/acdh-oeaw/cms/commit/11f826dfd716b7b19b3e4eb11361a7087ada1b65) Thanks [@stefanprobst](https://github.com/stefanprobst)! - allow uploading pptx, docx, xlsx, csv, rmd, zip, and mp4 files. they are always downloaded, not shown in the browser.
  image fields now only offer images, not pdfs

- [#32](https://github.com/acdh-oeaw/cms/pull/32) [`b6e2082`](https://github.com/acdh-oeaw/cms/commit/b6e20829e48f72823366c7a6595d8d3e2ed9e685) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add tables to rich text fields, with `nodes: ["table"]`. blocks can therefore no longer be named `table`, `tableRow`,
  `tableHeader`, or `tableCell`

- [#24](https://github.com/acdh-oeaw/cms/pull/24) [`a21c8ce`](https://github.com/acdh-oeaw/cms/commit/a21c8ce8ab9b335d26fee613d307832e1e3d63c7) Thanks [@stefanprobst](https://github.com/stefanprobst)! - breaking: `createCms()` builds the search index itself. instead of passing the result of `createSearchIndex()`, which was
  removed, pass `search: { backend, loadDocuments }`, and search with `cms.search()`. `loadDocuments()` gets a reader for
  the revision the index is built from, and `getRevision()` is not needed anymore

- [#43](https://github.com/acdh-oeaw/cms/pull/43) [`80632c3`](https://github.com/acdh-oeaw/cms/commit/80632c3d106f6380ff942fa636b710e9c7a5c735) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add an `id` to sections, i.e. items of `blocks` fields, which stays the same when they are moved, or edited. existing content
  does not need to be changed

- [#34](https://github.com/acdh-oeaw/cms/pull/34) [`11f826d`](https://github.com/acdh-oeaw/cms/commit/11f826dfd716b7b19b3e4eb11361a7087ada1b65) Thanks [@stefanprobst](https://github.com/stefanprobst)! - allow links to a heading of another entry in rich text, stored as `entry:<collection>/<id>#<heading id>`

- [#42](https://github.com/acdh-oeaw/cms/pull/42) [`04e1171`](https://github.com/acdh-oeaw/cms/commit/04e117116047323c1d58dd1939147b0e13711588) Thanks [@stefanprobst](https://github.com/stefanprobst)! - publish an entry in a single language, while changes to other languages stay in the draft

- [#28](https://github.com/acdh-oeaw/cms/pull/28) [`a59ac79`](https://github.com/acdh-oeaw/cms/commit/a59ac79222d5f801d23c9e5f51695fce065bd580) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `linkCollections` to rich text fields, for links to entries and files, and `resolveLinks()` to readers, which replaces
  them with paths

- [#27](https://github.com/acdh-oeaw/cms/pull/27) [`9b2878a`](https://github.com/acdh-oeaw/cms/commit/9b2878ac71de2787405c53a591a64e3f50bee398) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `numberBlocks()` to number blocks in rich text, e.g. footnotes

- [#23](https://github.com/acdh-oeaw/cms/pull/23) [`aa9d507`](https://github.com/acdh-oeaw/cms/commit/aa9d507c43c44fdc35623b5147a02a7e629b3474) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add a `logger` option to `createCms()`, and log failures which were ignored before: failed rebuilds of the search index,
  and rate limits of the content storage. adapters for other frameworks can pass a `logger` instead of `logError` in the
  `RequestContext`

- [#30](https://github.com/acdh-oeaw/cms/pull/30) [`65fe300`](https://github.com/acdh-oeaw/cms/commit/65fe3008467ea85027e0fe9861ea49b0f03fd030) Thanks [@stefanprobst](https://github.com/stefanprobst)! - show rich text fields without `nodes` and `blocks`, e.g. for captions, like a text input which grows with its text, with
  the toolbar next to the label while the field is used

- [#45](https://github.com/acdh-oeaw/cms/pull/45) [`7b937f1`](https://github.com/acdh-oeaw/cms/commit/7b937f13e7c450ee5a29a69594bd057f48a6c748) Thanks [@stefanprobst](https://github.com/stefanprobst)! - accept a function in `withCms()`, for a next.js config which depends on the phase

- [#44](https://github.com/acdh-oeaw/cms/pull/44) [`644d829`](https://github.com/acdh-oeaw/cms/commit/644d8290716fe5ce62c00dc658b23d1da5210f20) Thanks [@stefanprobst](https://github.com/stefanprobst)! - merge changes two people made to the same entry, e.g. to different languages, when saving a draft

- [#33](https://github.com/acdh-oeaw/cms/pull/33) [`6ce06e9`](https://github.com/acdh-oeaw/cms/commit/6ce06e979e3245170784a21b869a9c7be03e6406) Thanks [@stefanprobst](https://github.com/stefanprobst)! - read entries from github in batches of up to 100, instead of one request per entry, which could exceed github's rate
  limits on sites with many entries. at most 20 requests are sent at a time, see `maxConcurrentRequests` of
  `createGitHubClient()`

- [#20](https://github.com/acdh-oeaw/cms/pull/20) [`0988c60`](https://github.com/acdh-oeaw/cms/commit/0988c605a7e7c576f33be324d060de7f4db168cf) Thanks [@stefanprobst](https://github.com/stefanprobst)! - breaking: prefix all tailwind classes of the admin ui with `cms:`, and add `@acdh-oeaw/cms/admin/theme.css`, so that apps can use
  tailwind on admin pages of their own. apps which used classes of the admin ui need to add a stylesheet for them, see
  `docs/admin-ui.md`

- [#25](https://github.com/acdh-oeaw/cms/pull/25) [`44e51c8`](https://github.com/acdh-oeaw/cms/commit/44e51c8fd90ba38b2a35c87a7a14fb7ccdf302ec) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `validation` to rich text fields, and `hasRichTextContent()` to require some text. optional rich text fields are now
  left out when they are cleared in the editor, like other optional fields

  fix undoing changes to rich text in a block of another rich text field, which was not shown in the block

  fix adding a link in rich text with the enter key, which also saved the entry, and clearing optional fields in rich text
  blocks, which kept the previous value

- [#40](https://github.com/acdh-oeaw/cms/pull/40) [`f865d5a`](https://github.com/acdh-oeaw/cms/commit/f865d5aa44a7f9dd46c850e335ad1ad0abe00225) Thanks [@stefanprobst](https://github.com/stefanprobst)! - show another language next to the one which is edited, to translate from. show how many languages an entry is translated to, and
  tell apart what is shared by all languages from texts in shared sections, which are translated

- [#31](https://github.com/acdh-oeaw/cms/pull/31) [`91aa56d`](https://github.com/acdh-oeaw/cms/commit/91aa56df567deca701cd58218753bf6e5608e20c) Thanks [@stefanprobst](https://github.com/stefanprobst)! - collapse blocks in rich text, sections, and the items of arrays with lists or long texts, e.g. the sessions of an event, to
  their first text in the editor, until they are opened. their fields are only rendered then, so long entries open faster

  only render fields again when their value changes, which makes typing faster in entries with many references

  fix ctrl+home and ctrl+end in rich text in a block, which moved to the text around the block

- [#35](https://github.com/acdh-oeaw/cms/pull/35) [`4c5b4d0`](https://github.com/acdh-oeaw/cms/commit/4c5b4d0d4a6d6e308f8d2d5509bfc47a64ba5496) Thanks [@stefanprobst](https://github.com/stefanprobst)! - type the names of locales: in the `locales` of an entry, in `getContentAlternates()`, and, with `Register`, in `preview`

- [#38](https://github.com/acdh-oeaw/cms/pull/38) [`d0a6a30`](https://github.com/acdh-oeaw/cms/commit/d0a6a3055965a5d5b7c33ddf9cf2f36855ae5f28) Thanks [@stefanprobst](https://github.com/stefanprobst)! - set the language and direction of inputs for translated fields, for spell checking, screen readers, and right-to-left languages.
  add `lang` to `locales`, for names which are not language tags

- [#18](https://github.com/acdh-oeaw/cms/pull/18) [`8a726db`](https://github.com/acdh-oeaw/cms/commit/8a726db9def92ed3e43df2b1f6e33fe481322b52) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add translated content: `locales` in the config, `translatedFields` for collections, singletons, and blocks, `withLocale()` for
  readers, `getContentAlternates()`, and `locale` for search documents and queries

- [#19](https://github.com/acdh-oeaw/cms/pull/19) [`0f57189`](https://github.com/acdh-oeaw/cms/commit/0f57189d68b91c57c5099f3dab8713150df25004) Thanks [@stefanprobst](https://github.com/stefanprobst)! - add `@acdh-oeaw/cms/admin/components`, for admin pages of the app itself which look like the rest of the admin ui, and
  document its design tokens

- [#41](https://github.com/acdh-oeaw/cms/pull/41) [`11175d4`](https://github.com/acdh-oeaw/cms/commit/11175d46c910634d6d6c474cb2d7476c6d3f892a) Thanks [@stefanprobst](https://github.com/stefanprobst)! - allow saving drafts which are incomplete, e.g. with a translation which was only started. they are validated before they are
  reviewed, or published. previews leave out incomplete translations, and drafts with other issues

### Patch Changes

- [#16](https://github.com/acdh-oeaw/cms/pull/16) [`ce794c9`](https://github.com/acdh-oeaw/cms/commit/ce794c9b2ad897e4dc3fae94223fc4913ef632bf) Thanks [@stefanprobst](https://github.com/stefanprobst)! - fix layout shift on the media library page, by rendering the uploader on the server, and on the media detail page, by
  reserving space for the preview image

- [#31](https://github.com/acdh-oeaw/cms/pull/31) [`91aa56d`](https://github.com/acdh-oeaw/cms/commit/91aa56df567deca701cd58218753bf6e5608e20c) Thanks [@stefanprobst](https://github.com/stefanprobst)! - make typing much faster in entries with many fields, by not rendering all inputs again on every keystroke

- [#30](https://github.com/acdh-oeaw/cms/pull/30) [`65fe300`](https://github.com/acdh-oeaw/cms/commit/65fe3008467ea85027e0fe9861ea49b0f03fd030) Thanks [@stefanprobst](https://github.com/stefanprobst)! - fix rich text in blocks of another rich text field, which was shown without e.g. bullets, headings, and space between
  paragraphs in the editor

- [#30](https://github.com/acdh-oeaw/cms/pull/30) [`65fe300`](https://github.com/acdh-oeaw/cms/commit/65fe3008467ea85027e0fe9861ea49b0f03fd030) Thanks [@stefanprobst](https://github.com/stefanprobst)! - make typing faster in entries with many fields, by not rendering all of them again on every keystroke

- [#22](https://github.com/acdh-oeaw/cms/pull/22) [`adc71c3`](https://github.com/acdh-oeaw/cms/commit/adc71c325cc4808a8781b81d8e155528965bda73) Thanks [@stefanprobst](https://github.com/stefanprobst)! - always throw a `RefNotFoundError` when a ref does not exist, e.g. the branch with the published content, and a
  `GitHubApiError` when a request to github's api fails during sign-in, instead of a plain `Error`

- [#34](https://github.com/acdh-oeaw/cms/pull/34) [`11f826d`](https://github.com/acdh-oeaw/cms/commit/11f826dfd716b7b19b3e4eb11361a7087ada1b65) Thanks [@stefanprobst](https://github.com/stefanprobst)! - keep links and formatting of inline code in the rich text editor, instead of removing them

## 0.2.0

### Minor Changes

- [#14](https://github.com/acdh-oeaw/cms/pull/14) [`6f5759e`](https://github.com/acdh-oeaw/cms/commit/6f5759e745e83eed383ea66dd876c4eccd3391c6) Thanks [@stefanprobst](https://github.com/stefanprobst)! - Export `getSafeReturnTo` from `@acdh-oeaw/cms/auth`, and `collectReferences`, with the types `EntryReference`, `Field`, and
  `Fields`, from `@acdh-oeaw/cms/schema`. Add a `head` option to the Astro integration, for a component which is rendered in the
  `<head>` of all admin pages.

## 0.1.0

### Minor Changes

- [#2](https://github.com/acdh-oeaw/cms/pull/2) [`33ac366`](https://github.com/acdh-oeaw/cms/commit/33ac3665562d5aa9743eebbd6c3b062d95b80357) Thanks [@stefanprobst](https://github.com/stefanprobst)! - Initial release: a Git-based CMS for Astro and Next.js sites, extracted from the STARDAST website, with interchangeable content
  storage, asset storage, and auth.
