import { createError, defineEventHandler, getRouterParam } from "nuxt/server";

import { getContent } from "../../../cms/content.ts";
import { numberFootnotes } from "../../../content/number-footnotes.ts";

export default defineEventHandler(async (event) => {
	const reader = (await getContent(event)).withLocale("en");
	const entry = await reader.entry("news", getRouterParam(event, "id", { decode: true })!);

	if (entry == null) {
		throw createError({ status: 404 });
	}

	const { title, summary, publicationDate, image } = entry.data;
	const authors = await reader.entries("people", entry.data.authors);
	const { content, footnotes } = numberFootnotes(await reader.resolveLinks(entry.data.content));

	return {
		title,
		summary,
		publicationDate,
		image,
		authors: authors.map((author) => author.data.name),
		content,
		footnotes,
	};
});
