import { type CmsImageProps, createCmsImage, createGetContent } from "@acdh-oeaw/cms/next";
import type { ReactNode } from "react";

import { getLocale } from "../i18n/server.ts";
import { cms } from "./server.ts";

const getAllContent = createGetContent(cms);

/** Content in the language of the page, for functions and components with `"use cache"`. */
export async function getContent() {
	return getAllContent({ locale: await getLocale() });
}

const Image = createCmsImage(cms, getAllContent);

/** With the alternative text in the language of the page. */
export async function CmsImage(props: Omit<CmsImageProps, "locale">): Promise<ReactNode> {
	return <Image {...props} locale={await getLocale()} />;
}
