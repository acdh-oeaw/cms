import { getSession } from "@acdh-oeaw/cms/nuxt/server";

import { loadAdminPage } from "../../admin/load-page.ts";
import { cms } from "../../cms/server.ts";

export default defineEventHandler(async (event) => {
	setResponseHeader(event, "cache-control", "private, no-store");

	const { url } = getQuery(event);

	if (typeof url !== "string" || !URL.canParse(url, "http://localhost")) {
		throw createError({ statusCode: 400 });
	}

	return loadAdminPage(await getSession(cms, event), new URL(url, "http://localhost"));
});
