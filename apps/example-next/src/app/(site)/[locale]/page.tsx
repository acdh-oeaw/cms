import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import type { ReactNode } from "react";

import { getContent } from "../../../cms/content.tsx";
import { LanguageLinks } from "../../../components/language-links.tsx";
import { NotTranslated } from "../../../components/not-translated.tsx";
import { Sections } from "../../../components/sections.tsx";
import { getAlternates } from "../../../i18n/metadata.ts";

export const metadata: Metadata = { alternates: getAlternates("/") };

export default async function HomePage(): Promise<ReactNode> {
	"use cache";

	/** Invalidated when the content changes, so it can be cached for long. */
	cacheLife("max");

	const content = await getContent();
	const home = await content.singleton("home");

	if (home == null) {
		return null;
	}

	if (!home.isTranslated) {
		return <NotTranslated path="/" available={home.locales} />;
	}

	const { data } = home;

	return (
		<>
			<h1>{data.title}</h1>
			<p>{data.lead}</p>
			<Sections sections={await content.resolveLinks(data.sections)} />
			<LanguageLinks path="/" available={home.locales} />
		</>
	);
}
