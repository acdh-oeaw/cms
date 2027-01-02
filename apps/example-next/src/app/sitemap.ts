import { getContentPaths } from "@acdh-oeaw/cms";
import type { MetadataRoute } from "next";

import { getAllContent } from "../cms/content.tsx";
import { cms } from "../cms/server.ts";
import { getLocalizedPath, routing } from "../i18n/routing.ts";

/** Pages which are not the `preview` of an entry. */
const paths = ["/news"];

/** Has no `hreflang` links, since the pages have them, see `getAlternates()`. One of both is enough. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const contentPaths = await getContentPaths(cms.config, await getAllContent());
	const otherPaths = routing.locales.flatMap((locale) =>
		paths.map((path) => getLocalizedPath(locale, path)),
	);

	const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";

	return [...new Set([...contentPaths, ...otherPaths])].map((path) => {
		return { url: new URL(path, baseUrl).href };
	});
}
