import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import type { ReactNode } from "react";

import { getContent } from "../../../../cms/content.tsx";
import { LanguageLinks } from "../../../../components/language-links.tsx";
import { getAlternates } from "../../../../i18n/metadata.ts";
import { messages } from "../../../../i18n/messages.ts";
import { getLocalizedPath } from "../../../../i18n/locales.ts";
import { getLocale } from "../../../../i18n/server.ts";

export async function generateMetadata(): Promise<Metadata> {
	return { title: messages[await getLocale()].news, alternates: getAlternates("/news") };
}

export default async function NewsPage(): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const locale = await getLocale();
	const content = await getContent();
	/** Only what is translated. */
	const news = await content.list("news");

	return (
		<>
			<h1>{messages[locale].news}</h1>
			<ul>
				{news.map((entry) => (
					<li key={entry.id}>
						<a href={getLocalizedPath(locale, `/news/${entry.id}`)}>{entry.data.title}</a> (
						{entry.data.publicationDate})
					</li>
				))}
			</ul>
			<LanguageLinks path="/news" />
		</>
	);
}
