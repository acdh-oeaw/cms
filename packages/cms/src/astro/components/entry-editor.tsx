import type { ReactNode } from "react";
import { blockEditors } from "virtual:acdh-cms/block-editors";
import { config } from "virtual:acdh-cms/config";

import {
	EntryEditor as BaseEntryEditor,
	type EntryEditorProps,
} from "../../admin/components/entry-editor.tsx";

/** Imports the config, and components of the app, in the browser, since they cannot be passed to an island. */
export function EntryEditor(props: Omit<EntryEditorProps, "blockEditors" | "config">): ReactNode {
	return <BaseEntryEditor {...props} config={config} blockEditors={blockEditors} />;
}
