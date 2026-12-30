import { createError, defineEventHandler } from "nuxt/server";

import { getContent } from "../../cms/content.ts";
import { numberFootnotes } from "../../content/number-footnotes.ts";

export default defineEventHandler(async (event) => {
	const content = (await getContent(event)).withLocale("en");
	const home = await content.singleton("home");

	if (home == null) {
		throw createError({ status: 404 });
	}

	const { title, lead } = home.data;
	const { content: sections, footnotes } = numberFootnotes(
		await content.resolveLinks(home.data.sections),
	);

	return { title, lead, sections, footnotes };
});
