import { getContent } from "../../cms/content.ts";

export default defineEventHandler(async (event) => {
	/** The list changes at midnight (utc), without any change to the content. */
	setResponseHeader(event, "cache-control", "no-store");

	const events = await (await getContent(event)).list("events");
	const today = new Date().toISOString().slice(0, 10);

	return events
		.filter(({ data }) => data.date >= today)
		.map(({ id, data }) => {
			return { id, title: data.title, date: data.date };
		});
});
