import { createAdminLayout } from "@acdh-oeaw/cms/next/admin";

import { options } from "../../../cms/options.ts";
import { cms } from "../../../cms/server.ts";
import "./theme.css";

export default createAdminLayout(cms, options);
