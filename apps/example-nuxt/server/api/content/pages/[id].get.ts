import { getContent } from "../../../cms/request.ts";
import { numberFootnotes } from "../../../content/number-footnotes.ts";

export default defineEventHandler(async (event) => {
	const content = await getContent(event);
	const page = await content.entry("pages", getRouterParam(event, "id", { decode: true })!);

	if (page == null) {
		throw createError({ statusCode: 404 });
	}

	const { content: sections, footnotes } = numberFootnotes(
		await content.resolveLinks(page.data.sections),
	);

	return { title: page.data.title, sections, footnotes };
});
