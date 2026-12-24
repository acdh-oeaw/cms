import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { Link } from "../i18n/navigation.ts";
import { locales, routing } from "../i18n/routing.ts";

interface LanguageLinksProps {
	/** Of the page, without the language. */
	path: string;
	/** What the page is available in. */
	available?: ReadonlyArray<string>;
}

/** Links to the same page in other languages - rendered by pages, since layouts do not know what is translated. */
export async function LanguageLinks(props: LanguageLinksProps): Promise<ReactNode> {
	const { path, available = routing.locales } = props;

	const current = await getLocale();
	const t = await getTranslations("LanguageLinks");
	const others = routing.locales.filter(
		(locale) => locale !== current && available.includes(locale),
	);

	if (others.length === 0) {
		return null;
	}

	return (
		<nav aria-label={t("label")}>
			{others.map((locale) => (
				<Link key={locale} href={path} locale={locale} lang={locale}>
					{locales[locale].label}
				</Link>
			))}
		</nav>
	);
}
