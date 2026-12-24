import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { type ReactNode, Suspense } from "react";

import { getContent } from "../../../../cms/content.tsx";
import { LanguageLinks } from "../../../../components/language-links.tsx";
import { getAlternates } from "../../../../i18n/metadata.ts";
import { messages } from "../../../../i18n/messages.ts";
import { getLocale } from "../../../../i18n/server.ts";

export async function generateMetadata(): Promise<Metadata> {
	return {
		title: messages[await getLocale()].upcomingEvents,
		alternates: getAlternates("/events"),
	};
}

const day = 24 * 60 * 60 * 1000;

/** The list changes at midnight (utc), without any change to the content. */
async function UpcomingEvents(): Promise<ReactNode> {
	"use cache";

	const now = Date.now();
	const today = new Date(now).toISOString().slice(0, 10);
	const untilMidnight = Math.ceil((day - (now % day)) / 1000);

	cacheLife({ stale: 30, revalidate: untilMidnight, expire: untilMidnight + 1 });

	const content = await getContent();
	const events = await content.list("events");
	const upcoming = events.filter((event) => event.data.date >= today);

	return (
		<ul>
			{upcoming.map((event) => (
				<li key={event.id}>
					{event.data.title} ({event.data.date})
				</li>
			))}
		</ul>
	);
}

export default async function EventsPage(): Promise<ReactNode> {
	const t = messages[await getLocale()];

	return (
		<>
			<h1>{t.upcomingEvents}</h1>
			{/* Not prerendered shortly before midnight, when it would be outdated right away. */}
			<Suspense>
				<UpcomingEvents />
			</Suspense>
			<LanguageLinks path="/events" />
		</>
	);
}
