---
"@acdh-oeaw/cms": minor
---

add `validation` to rich text fields, and `hasRichTextContent()` to require some text. optional rich text fields are now
left out when they are cleared in the editor, like other optional fields

fix undoing changes to rich text in a block of another rich text field, which was not shown in the block

fix adding a link in rich text with the enter key, which also saved the entry, and clearing optional fields in rich text
blocks, which kept the previous value
