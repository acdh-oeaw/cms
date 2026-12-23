import type { ReactNode } from "react";
import { config } from "virtual:acdh-cms/config";

import {
	EntryEditor as BaseEntryEditor,
	type EntryEditorProps,
} from "../../admin/components/entry-editor.tsx";

/** Imports the config in the browser, since it cannot be passed to an island. */
export function EntryEditor(props: Omit<EntryEditorProps, "config">): ReactNode {
	return <BaseEntryEditor {...props} config={config} />;
}
