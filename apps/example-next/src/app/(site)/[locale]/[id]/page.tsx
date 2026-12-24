import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { getContent } from "../../../../cms/content.tsx";
import { LanguageLinks } from "../../../../components/language-links.tsx";
import { NotTranslated } from "../../../../components/not-translated.tsx";
import { Sections } from "../../../../components/sections.tsx";
import { getAlternates } from "../../../../i18n/metadata.ts";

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

async function getPage(id: string) {
	"use cache";

	cacheLife("max");

	const content = await getContent();

	return content.entry("pages", id);
}

/** Images in the content are only cached, and tagged, when they are rendered in a cached component. */
async function CachedSections(props: { id: string }): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const page = await getPage(props.id);

	if (page?.isTranslated !== true) {
		return null;
	}

	const content = await getContent();

	return <Sections sections={await content.resolveLinks(page.data.sections)} />;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
	const { id } = await props.params;

	const page = await getPage(id);

	if (page == null) {
		return {};
	}

	const t = await getTranslations("NotTranslated");

	return {
		title: page.isTranslated ? page.data.title : t("title"),
		alternates: getAlternates(`/${id}`, page.locales),
		robots: page.isTranslated ? undefined : { index: false },
	};
}

export default async function Page(props: PageProps): Promise<ReactNode> {
	const { id } = await props.params;
	const page = await getPage(id);

	if (page == null) {
		notFound();
	}

	if (!page.isTranslated) {
		return <NotTranslated path={`/${id}`} available={page.locales} />;
	}

	return (
		<>
			<h1>{page.data.title}</h1>
			<CachedSections id={id} />
			<LanguageLinks path={`/${id}`} available={page.locales} />
		</>
	);
}
