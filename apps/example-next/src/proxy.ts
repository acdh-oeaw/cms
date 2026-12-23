import { createProxy } from "@acdh-oeaw/cms/next/proxy";

import { cms } from "./cms/server.ts";

export const proxy = createProxy(cms);

/** All pages, but neither api routes, nor files. */
export const config = { matcher: ["/((?!api/|media/|_next/|.*\\..*).*)"] };
