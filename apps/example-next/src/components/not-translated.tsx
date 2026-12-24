import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LanguageLinks } from "./language-links.tsx";

/** Instead of an entry which exists, but not in the language of the page. */
export async function NotTranslated(props: {
	path: string;
	available: ReadonlyArray<string>;
}): Promise<ReactNode> {
	const { path, available } = props;

	const t = await getTranslations("NotTranslated");

	return (
		<>
			<h1>{t("title")}</h1>
			<p>{t("text")}</p>
			<LanguageLinks path={path} available={available} />
		</>
	);
}
