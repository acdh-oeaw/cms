import type { ReactNode } from "react";

import { getLocalizedPath, localeNames, locales } from "../i18n/locales.ts";
import { messages } from "../i18n/messages.ts";
import { getLocale } from "../i18n/server.ts";

interface LanguageLinksProps {
	/** Of the page, without the language. */
	path: string;
	/** What the page is available in. */
	available?: ReadonlyArray<string>;
}

/** Links to the same page in other languages - rendered by pages, since layouts do not know what is translated. */
export async function LanguageLinks(props: LanguageLinksProps): Promise<ReactNode> {
	const { path, available = localeNames } = props;

	const current = await getLocale();
	const others = localeNames.filter((locale) => locale !== current && available.includes(locale));

	if (others.length === 0) {
		return null;
	}

	return (
		<nav aria-label={messages[current].languages}>
			{others.map((locale) => (
				<a key={locale} href={getLocalizedPath(locale, path)} hrefLang={locale} lang={locale}>
					{locales[locale].label}
				</a>
			))}
		</nav>
	);
}
