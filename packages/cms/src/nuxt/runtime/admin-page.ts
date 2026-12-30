import { type EventHandler, createError, defineEventHandler, getQuery } from "nuxt/server";
import { brand, navigation } from "virtual:acdh-cms/options";
import { cms } from "virtual:acdh-cms/server";

import { loadAdminPage } from "../load-page.ts";
import { getSession } from "../request.ts";

/** The data for the page of the admin ui at `?url`. */
const adminPage: EventHandler = defineEventHandler(async (event) => {
	event.res.headers.set("cache-control", "private, no-store");

	const { url } = getQuery(event);

	if (typeof url !== "string" || !URL.canParse(url, "http://localhost")) {
		throw createError({ status: 400 });
	}

	return loadAdminPage(cms, await getSession(cms, event), new URL(url, "http://localhost"), {
		brand,
		navigation,
	});
});

export default adminPage;
