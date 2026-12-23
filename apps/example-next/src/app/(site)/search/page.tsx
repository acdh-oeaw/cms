import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";

import { search } from "../../../cms/server.ts";

export const metadata: Metadata = { title: "Search" };

interface SearchPageProps {
	searchParams: Promise<{ q?: Array<string> | string }>;
}

/** Not cached: every query is a separate page, and changes with any content. */
async function SearchResults(props: SearchPageProps): Promise<ReactNode> {
	const { q } = await props.searchParams;
	const query = typeof q === "string" ? q.trim() : "";
	const results = query !== "" ? await search.search({ query, page: 1, perPage: 10 }) : undefined;

	return (
		<>
			<form>
				<input type="search" name="q" defaultValue={query} aria-label="Search" />
				<button type="submit">Search</button>
			</form>
			{results != null && (
				<>
					<p>{`${String(results.total)} results`}</p>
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

export default function SearchPage(props: SearchPageProps): ReactNode {
	return (
		<>
			<h1>Search</h1>
			<Suspense>
				<SearchResults searchParams={props.searchParams} />
			</Suspense>
		</>
	);
}
