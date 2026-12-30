import { getSession } from "@acdh-oeaw/cms/nuxt/server";
import { createError, defineEventHandler } from "nuxt/server";

import { cms } from "../cms/server.ts";

/** For a page of the admin ui, so it checks the session itself: the module only guards pages. */
export default defineEventHandler(async (event) => {
	event.res.headers.set("cache-control", "private, no-store");

	if ((await getSession(cms, event)) == null) {
		throw createError({ status: 401 });
	}

	const reader = cms.createReader();
	const [people, news] = await Promise.all([reader.list("people"), reader.list("news")]);

	return people.map(({ id, data }) => {
		return {
			id,
			name: data.name,
			count: news.filter((entry) => entry.data.authors.includes(id)).length,
		};
	});
});
