---
"@acdh-oeaw/cms": minor
---

add the option `branchPrefix` to `createGitHubStorage()`, so that deployments which publish to different branches of a repository, e.g. previews of a pull request, do not share their drafts, and comments. other storages can set `refPrefix`
