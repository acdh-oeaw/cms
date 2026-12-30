import { createError, defineEventHandler, getRouterParam } from "nuxt/server";

import { getContent } from "../../../cms/content.ts";
import { numberFootnotes } from "../../../content/number-footnotes.ts";

export default defineEventHandler(async (event) => {
	const content = (await getContent(event)).withLocale("en");
	const page = await content.entry("pages", getRouterParam(event, "id", { decode: true })!);

	if (page == null) {
		throw createError({ status: 404 });
	}

	const { content: sections, footnotes } = numberFootnotes(
		await content.resolveLinks(page.data.sections),
	);

	return { title: page.data.title, sections, footnotes };
});
