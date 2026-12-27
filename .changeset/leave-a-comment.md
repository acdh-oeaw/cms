---
"@acdh-oeaw/cms": minor
---

add comments on entries, their fields, and sections. they can be resolved, and stay when a draft is published. they are stored on the branch `cms/comments`, which must not be deleted, and are readable for everyone who can read the repository. for admin uis of your own, there are `useComments()`, and `createCommentsStore()`. a custom `commitMessage` is also called with the action `comment`
