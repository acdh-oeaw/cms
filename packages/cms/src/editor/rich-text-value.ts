import { type Editor, type JSONContent, createDocument } from "@tiptap/core";

import {
	type RichTextDocument,
	type RichTextField,
	hasRichTextContent,
} from "../schema/rich-text.ts";

/** The value of the field: `undefined` for an optional one without content. */
export function getRichTextValue(
	editor: Editor,
	field: RichTextField,
): RichTextDocument | undefined {
	const document = editor.getJSON() as RichTextDocument;

	return field.optional === true && !hasRichTextContent(document) ? undefined : document;
}

/**
 * Shows a value which was changed outside of the editor, e.g. in a block of another one, when a change is undone there. This
 * is not a step in the history of this editor, and not reported back, which would discard what can be redone.
 */
export function setRichTextValue(editor: Editor, value: unknown): void {
	const content = (value ?? null) as JSONContent | null;

	/** Keeps the selection when only the object is a different one. */
	if (!createDocument(content, editor.schema).eq(editor.state.doc)) {
		editor.chain().setMeta("addToHistory", false).setContent(content, { emitUpdate: false }).run();
	}
}
