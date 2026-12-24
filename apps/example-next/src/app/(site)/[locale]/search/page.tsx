import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";

import { search } from "../../../../cms/server.ts";
import { LanguageLinks } from "../../../../components/language-links.tsx";
import { getAlternates } from "../../../../i18n/metadata.ts";

export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations("SearchPage");

	return { title: t("title"), alternates: getAlternates("/search") };
}

interface SearchPageProps {
	searchParams: Promise<{ q?: Array<string> | string }>;
}

/** Not cached: every query is a separate page, and changes with any content. */
async function SearchResults(props: SearchPageProps): Promise<ReactNode> {
	const { q } = await props.searchParams;
	const locale = await getLocale();
	const t = await getTranslations("SearchPage");
	const query = typeof q === "string" ? q.trim() : "";
	const results =
		query !== "" ? await search.search({ query, locale, page: 1, perPage: 10 }) : undefined;

	return (
		<>
			<form>
				<input type="search" name="q" defaultValue={query} aria-label={t("title")} />
				<button type="submit">{t("title")}</button>
			</form>
			{results != null && (
				<>
					<p>{t("results", { count: results.total })}</p>
					<ul>
						{results.hits.map((hit) => (
							<li key={hit.document.id}>
								<a href={hit.document.url}>{hit.document.title}</a>
								<p>
									{hit.snippet.map((segment, index) =>
										// oxlint-disable-next-line react/no-array-index-key
										segment.highlight ? <mark key={index}>{segment.text}</mark> : segment.text,
									)}
								</p>
							</li>
						))}
					</ul>
				</>
			)}
		</>
	);
}

export default async function SearchPage(props: SearchPageProps): Promise<ReactNode> {
	const t = await getTranslations("SearchPage");

	return (
		<>
			<h1>{t("title")}</h1>
			<Suspense>
				<SearchResults searchParams={props.searchParams} />
			</Suspense>
			<LanguageLinks path="/search" />
		</>
	);
}
