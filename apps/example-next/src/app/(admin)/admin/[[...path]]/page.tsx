import { createAdminPage } from "@acdh-oeaw/cms/next/admin";

import { EntryEditor } from "../../../../cms/entry-editor.ts";
import { options } from "../../../../cms/options.ts";
import { cms } from "../../../../cms/server.ts";

export default createAdminPage(cms, { ...options, EntryEditor });
