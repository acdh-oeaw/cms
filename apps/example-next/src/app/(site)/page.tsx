import { cacheLife } from "next/cache";
import type { ReactNode } from "react";

import { getContent } from "../../cms/content.ts";
import { Sections } from "../../components/sections.tsx";

export default async function HomePage(): Promise<ReactNode> {
	"use cache";

	/** Invalidated when the content changes, so it can be cached for long. */
	cacheLife("max");

	const content = await getContent();
	const home = await content.singleton("home");

	if (home == null) {
		return null;
	}

	return (
		<>
			<h1>{home.title}</h1>
			<p>{home.lead}</p>
			<Sections sections={home.sections} />
		</>
	);
}
