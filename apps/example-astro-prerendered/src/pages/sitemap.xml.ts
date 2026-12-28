import { getContentPaths } from "@acdh-oeaw/cms";
import type { APIRoute } from "astro";

import { config } from "../cms/config.ts";

/** Pages which are not the `preview` of an entry. */
const paths = ["/news"];

/** Part of the build, like the pages. */
export const GET: APIRoute = async ({ locals, site }) => {
	const contentPaths = await getContentPaths(config, locals.content);

	const urls = [...contentPaths, ...paths].map(
		(path) => `\t<url><loc>${new URL(path, site).href}</loc></url>\n`,
	);

	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("")}</urlset>\n`,
		{ headers: { "content-type": "application/xml" } },
	);
};
