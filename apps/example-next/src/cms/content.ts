import { createCmsImage, createGetContent } from "@acdh-oeaw/cms/next";

import { cms } from "./server.ts";

/** For functions and components with `"use cache"`. */
export const getContent = createGetContent(cms);

export const CmsImage = createCmsImage(cms, getContent);
