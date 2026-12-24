import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { getContent } from "../../../../cms/content.tsx";
import { LanguageLinks } from "../../../../components/language-links.tsx";
import { getAlternates } from "../../../../i18n/metadata.ts";
import { Link } from "../../../../i18n/navigation.ts";

export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations("NewsPage");

	return { title: t("title"), alternates: getAlternates("/news") };
}

export default async function NewsPage(): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const t = await getTranslations("NewsPage");
	const content = await getContent();
	/** Only what is translated. */
	const news = await content.list("news");

	return (
		<>
			<h1>{t("title")}</h1>
			<ul>
				{news.map((entry) => (
					<li key={entry.id}>
						<Link href={`/news/${entry.id}`}>{entry.data.title}</Link> ({entry.data.publicationDate}
						)
					</li>
				))}
			</ul>
			<LanguageLinks path="/news" />
		</>
	);
}
