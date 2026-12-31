import type { ReactNode } from "react";
import { blocks } from "virtual:acdh-cms/components";
import { config } from "virtual:acdh-cms/config";

import {
	EntryEditor as BaseEntryEditor,
	type EntryEditorProps,
} from "../../admin/components/entry-editor.tsx";

/** Imports the config, and components of the app, in the browser, since they cannot be passed to an island. */
export function EntryEditor(props: Omit<EntryEditorProps, "blocks" | "config">): ReactNode {
	return <BaseEntryEditor {...props} config={config} blocks={blocks} />;
}
