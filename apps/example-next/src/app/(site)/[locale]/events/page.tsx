import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";

import { getContent } from "../../../../cms/content.tsx";
import { LanguageLinks } from "../../../../components/language-links.tsx";
import { getAlternates } from "../../../../i18n/metadata.ts";

export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations("EventsPage");

	return { title: t("title"), alternates: getAlternates("/events") };
}

const day = 24 * 60 * 60 * 1000;

/** The list changes at midnight (utc), without any change to the content. */
async function getToday(): Promise<string> {
	"use cache";

	const now = Date.now();
	const untilMidnight = Math.ceil((day - (now % day)) / 1000);

	cacheLife({ stale: 30, revalidate: untilMidnight, expire: untilMidnight + 1 });

	return new Date(now).toISOString().slice(0, 10);
}

async function UpcomingEvents(): Promise<ReactNode> {
	const today = await getToday();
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
	const t = await getTranslations("EventsPage");

	return (
		<>
			<h1>{t("title")}</h1>
			{/* Not prerendered shortly before midnight, when it would be outdated right away. */}
			<Suspense>
				<UpcomingEvents />
			</Suspense>
			<LanguageLinks path="/events" />
		</>
	);
}
