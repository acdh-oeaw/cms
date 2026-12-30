import { type EventHandler, createError, defineEventHandler } from "nuxt/server";
import { brand, navigation } from "virtual:acdh-cms/options";
import { cms } from "virtual:acdh-cms/server";

import { loadAdminNavigation } from "../load-page.ts";
import { getSession } from "../request.ts";
import { getPageUrl } from "./page-url.ts";

/** The navigation for the app's own page at `?url`, see `AdminLayout`. */
const adminNavigation: EventHandler = defineEventHandler(async (event) => {
	const url = getPageUrl(event);
	const session = await getSession(cms, event);

	if (session == null) {
		throw createError({ status: 401 });
	}

	return loadAdminNavigation(cms, session, url, { brand, navigation });
});

export default adminNavigation;
