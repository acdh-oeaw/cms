---
"@acdh-oeaw/cms": minor
---

editors can approve drafts, or request changes with a note, when a review was requested. an approval ends when the draft changes

breaking, for admin uis of your own: the editor, and its props, have a `review` with a `status`, instead of `isReviewRequested`, and `review` of the drafts returned by `loadDashboard()` is also set when changes were requested. `cms.drafts.getReview()` replaces `getReviewRequest()`, and the type `Review` replaces `ReviewRequest`. a `commitMessage` of your own is also called with the actions `approve`, and `request-changes`
