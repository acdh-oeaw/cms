import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import type { ReactNode } from "react";

import { getContent } from "../../../cms/content.ts";

export const metadata: Metadata = { title: "News" };

export default async function NewsPage(): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const content = await getContent();
	const news = await content.list("news");

	return (
		<>
			<h1>News</h1>
			<ul>
				{news.map((entry) => (
					<li key={entry.id}>
						<a href={`/news/${entry.id}`}>{entry.data.title}</a> ({entry.data.publicationDate})
					</li>
				))}
			</ul>
		</>
	);
}
