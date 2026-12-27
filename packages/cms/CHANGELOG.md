# @acdh-oeaw/cms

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
