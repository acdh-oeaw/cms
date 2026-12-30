import { defineEventHandler, getQuery } from "nuxt/server";

import { cms } from "../../cms/server.ts";

/** Only finds published content, also in a preview. */
export default defineEventHandler(async (event) => {
	const { q } = getQuery(event);
	const query = typeof q === "string" ? q.trim() : "";

	return query !== "" ? await cms.search({ query, page: 1, perPage: 10 }) : null;
});
