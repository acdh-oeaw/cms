import { createRouteHandlers } from "@acdh-oeaw/cms/next";

import { cms } from "./server.ts";

export const { DELETE, GET, HEAD, POST, PUT } = createRouteHandlers(cms);
