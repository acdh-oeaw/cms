import { loadAdminPage } from "../../admin/load-page.ts";
import { getSession, setPrivate } from "../../cms/request.ts";

export default defineEventHandler(async (event) => {
	setPrivate(event);

	const { url } = getQuery(event);

	if (typeof url !== "string" || !URL.canParse(url, "http://localhost")) {
		throw createError({ statusCode: 400 });
	}

	return loadAdminPage(await getSession(event), new URL(url, "http://localhost"));
});
