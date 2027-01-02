import {
	type CmsImageProps,
	type ContentQuery,
	createCmsImage,
	createGetContent,
	readContent,
} from "@acdh-oeaw/cms/next";
import { cacheLife } from "next/cache";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";

import { cms } from "./server.ts";

/** Only published content, which is invalidated when it changes, so it can be cached for long. */
async function readCached(query: ContentQuery): Promise<unknown> {
	"use cache";

	cacheLife("max");

	return readContent(cms, query);
}

/** In all languages. */
export const getAllContent = createGetContent(cms, readCached);

/** Content in the language of the page. */
export async function getContent() {
	return getAllContent({ locale: await getLocale() });
}

const Image = createCmsImage(cms, getAllContent);

/** With the alternative text in the language of the page. */
export async function CmsImage(props: Omit<CmsImageProps, "locale">): Promise<ReactNode> {
	return <Image {...props} locale={await getLocale()} />;
}
