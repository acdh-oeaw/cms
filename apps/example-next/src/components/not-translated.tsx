import type { ReactNode } from "react";

import { messages } from "../i18n/messages.ts";
import { getLocale } from "../i18n/server.ts";
import { LanguageLinks } from "./language-links.tsx";

/** Instead of an entry which exists, but not in the language of the page. */
export async function NotTranslated(props: {
	path: string;
	available: ReadonlyArray<string>;
}): Promise<ReactNode> {
	const { path, available } = props;

	const t = messages[await getLocale()];

	return (
		<>
			<h1>{t.notTranslated}</h1>
			<p>{t.notTranslatedText}</p>
			<LanguageLinks path={path} available={available} />
		</>
	);
}
