import { createGetContent } from "@acdh-oeaw/cms/nuxt/server";

import { cms } from "./server.ts";

/** Reads the content for a request to the api of the site: drafts in previews, and what is published otherwise. */
export const getContent = createGetContent(cms);
