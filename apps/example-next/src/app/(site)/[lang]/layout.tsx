import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { lang } from "next/root-params";
import { Fragment, type ReactNode } from "react";

import { cms } from "../../../cms/server.ts";
import {
	defaultLocale,
	getLocaleByPrefix,
	getLocalizedPath,
	localeNames,
	prefixes,
} from "../../../i18n/locales.ts";
import { messages } from "../../../i18n/messages.ts";
import "./layout.css";

export const metadata: Metadata = {
	/** `hreflang` links must be absolute. Static pages use the value from build time. */
	metadataBase: new URL(process.env.BASE_URL ?? "http://localhost:3000"),
	title: { default: "Example", template: "%s | Example" },
	icons: "/logo.svg",
};

/** Required for root parameters. Other values are not found, see `getLocale()`. */
export function generateStaticParams(): Array<{ lang: string }> {
	return localeNames.map((locale) => {
		return { lang: prefixes[locale] };
	});
}

async function PreviewNote(): Promise<ReactNode> {
	const { isEnabled } = await draftMode();

	if (!isEnabled) {
		return null;
	}

	const drafts = await cms.drafts.list();

	/** Not a `<Link>`, which could be prefetched, and end the preview. */
	return (
		<p role="status">
			Preview with {drafts.length} drafts. <a href="/api/cms/preview/exit">Exit preview</a>
		</p>
	);
}

export default async function Layout(props: { children: ReactNode }): Promise<ReactNode> {
	const { children } = props;

	/** Also rendered around the not-found page for unknown languages. */
	const locale = getLocaleByPrefix(await lang()) ?? defaultLocale;
	const t = messages[locale];

	const links = [
		{ href: getLocalizedPath(locale, "/"), label: t.home },
		{ href: getLocalizedPath(locale, "/about"), label: t.about },
		{ href: getLocalizedPath(locale, "/news"), label: t.news },
		{ href: getLocalizedPath(locale, "/events"), label: t.events },
		{ href: getLocalizedPath(locale, "/search"), label: t.search },
		{ href: "/admin", label: t.admin },
	];

	return (
		<html lang={locale}>
			<body>
				<PreviewNote />
				<nav>
					{links.map((link, index) => (
						<Fragment key={link.href}>
							{index > 0 && " | "}
							<a href={link.href}>{link.label}</a>
						</Fragment>
					))}
				</nav>
				<main>{children}</main>
			</body>
		</html>
	);
}
