import { defineEventHandler } from "nuxt/server";

import { getContent } from "../../cms/content.ts";

export default defineEventHandler(async (event) => {
	/** The list changes at midnight (utc), without any change to the content. */
	event.res.headers.set("cache-control", "no-store");

	const reader = (await getContent(event)).withLocale("en");
	const events = await reader.list("events");
	const today = new Date().toISOString().slice(0, 10);

	return events
		.filter(({ data }) => data.date >= today)
		.map(({ id, data }) => {
			const { title, description, date, format, isCancelled, programme } = data;

			return {
				id,
				title,
				description,
				date,
				isOnline: format === "online",
				isCancelled,
				talks: programme.flatMap((section) =>
					section.type === "talk" ? [{ id: section.id, title: section.data.title }] : [],
				),
			};
		});
});
