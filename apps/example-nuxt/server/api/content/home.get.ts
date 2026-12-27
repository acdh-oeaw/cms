import { getContent } from "../../cms/request.ts";
import { numberFootnotes } from "../../content/number-footnotes.ts";

export default defineEventHandler(async (event) => {
	const content = await getContent(event);
	const home = await content.singleton("home");

	if (home == null) {
		throw createError({ statusCode: 404 });
	}

	const { title, lead } = home;
	const { content: sections, footnotes } = numberFootnotes(
		await content.resolveLinks(home.sections),
	);

	return { title, lead, sections, footnotes };
});
