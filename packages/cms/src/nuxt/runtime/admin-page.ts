import { type EventHandler, defineEventHandler } from "nuxt/server";
import { brand, navigation } from "virtual:acdh-cms/options";
import { cms } from "virtual:acdh-cms/server";

import { loadAdminPage } from "../load-page.ts";
import { getSession } from "../request.ts";
import { getPageUrl } from "./page-url.ts";

/** The data for the page of the admin ui at `?url`. */
const adminPage: EventHandler = defineEventHandler(async (event) => {
	const url = getPageUrl(event);

	return loadAdminPage(cms, await getSession(cms, event), url, { brand, navigation });
});

export default adminPage;
