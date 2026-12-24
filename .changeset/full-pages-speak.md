---
"@acdh-oeaw/cms": minor
---

add `validation` to rich text fields, and `hasRichTextContent()` to require some text. optional rich text fields are now
left out when they are cleared in the editor, like other optional fields

fix adding a link in rich text with the enter key, which also saved the entry, and clearing optional fields in rich text
blocks, which kept the previous value
