---
"@acdh-oeaw/cms": patch
---

always throw a `RefNotFoundError` when a ref does not exist, e.g. the branch with the published content, and a
`GitHubApiError` when a request to github's api fails during sign-in, instead of a plain `Error`
