import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { type ReactNode, Suspense } from "react";

import { getContent } from "../../../cms/content.ts";

export const metadata: Metadata = { title: "Upcoming events" };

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

export default function EventsPage(): ReactNode {
	return (
		<>
			<h1>Upcoming events</h1>
			{/* Not prerendered shortly before midnight, when it would be outdated right away. */}
			<Suspense>
				<UpcomingEvents />
			</Suspense>
		</>
	);
}
