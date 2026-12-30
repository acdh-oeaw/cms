import { defineEventHandler } from "nuxt/server";

import { getContent } from "../../../cms/content.ts";

export default defineEventHandler(async (event) => {
	const news = await (await getContent(event)).list("news");

	return news.map(({ id, data }) => {
		return { id, title: data.title, publicationDate: data.publicationDate };
	});
});
