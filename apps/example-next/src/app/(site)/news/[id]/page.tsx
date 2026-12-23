import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { CmsImage, getContent } from "../../../../cms/content.ts";
import { Content } from "../../../../components/content.tsx";

/**
 * There is no `generateStaticParams()` on purpose: next.js would show the content from build time once more after it
 * changes, see https://github.com/vercel/next.js/pull/101927. The content itself is cached nevertheless.
 *
 * Which page to show is therefore only known when it is requested, so nothing can be shown before. Next.js refuses to
 * build such pages, unless they confirm that this is intended.
 */
export const instant = false;

interface PageProps {
	params: Promise<{ id: string }>;
}

async function getNews(id: string) {
	"use cache";

	cacheLife("max");

	const content = await getContent();

	return content.entry("news", id);
}

async function Article(props: { id: string }): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const content = await getContent();
	const entry = await content.entry("news", props.id);

	if (entry == null) {
		return null;
	}

	const { data } = entry;
	const authors = await content.entries("people", data.authors);

	return (
		<>
			<h1>{data.title}</h1>
			<p>{[data.publicationDate, ...authors.map((author) => author.data.name)].join(", ")}</p>
			<p>{data.summary}</p>
			{data.image != null && <CmsImage id={data.image} sizes="45rem" loading="eager" />}
			<Content value={data.content} />
		</>
	);
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
	const { id } = await props.params;

	return { title: (await getNews(id))?.data.title };
}

export default async function NewsEntryPage(props: PageProps): Promise<ReactNode> {
	const { id } = await props.params;

	if ((await getNews(id)) == null) {
		notFound();
	}

	return <Article id={id} />;
}
