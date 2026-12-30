import { getSession } from "@acdh-oeaw/cms/nuxt/server";
import { createError, defineEventHandler, getQuery } from "nuxt/server";

import { loadAdminPage } from "../../admin/load-page.ts";
import { cms } from "../../cms/server.ts";

export default defineEventHandler(async (event) => {
	event.res.headers.set("cache-control", "private, no-store");

	const { url } = getQuery(event);

	if (typeof url !== "string" || !URL.canParse(url, "http://localhost")) {
		throw createError({ status: 400 });
	}

	return loadAdminPage(await getSession(cms, event), new URL(url, "http://localhost"));
});
