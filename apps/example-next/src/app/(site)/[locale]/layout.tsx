import { getSession } from "@acdh-oeaw/cms/next";
import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";

import { cms } from "../../../cms/server.ts";
import { Link } from "../../../i18n/navigation.ts";
import { type Locale, routing } from "../../../i18n/routing.ts";
import "./layout.css";

export const metadata: Metadata = {
	/** `hreflang` links must be absolute. Static pages use the value from build time. */
	metadataBase: new URL(process.env.BASE_URL ?? "http://localhost:3000"),
	title: { default: "Example", template: "%s | Example" },
	icons: "/logo.svg",
};

/** Required for root parameters. Other values are not found, see `src/i18n/request.ts`. */
export function generateStaticParams(): Array<{ locale: Locale }> {
	return routing.locales.map((locale) => {
		return { locale };
	});
}

async function PreviewNote(): Promise<ReactNode> {
	const { isEnabled } = await draftMode();

	/** Draft mode stays on after signing out, so it does not say who is asking. */
	if (!isEnabled || (await getSession(cms)) == null) {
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

	const locale = await getLocale();
	const t = await getTranslations("Navigation");

	const links = [
		{ href: "/", label: t("home") },
		{ href: "/about", label: t("about") },
		{ href: "/news", label: t("news") },
		{ href: "/events", label: t("events") },
		{ href: "/search", label: t("search") },
	];

	return (
		<html lang={locale}>
			<body>
				{/* Links need the locale in the browser, but there are no client components with texts. */}
				<NextIntlClientProvider messages={null}>
					<PreviewNote />
					<nav>
						{links.map((link) => (
							<Fragment key={link.href}>
								<Link href={link.href}>{link.label}</Link>
								{" | "}
							</Fragment>
						))}
						<a href="/admin">{t("admin")}</a>
					</nav>
					<main>{children}</main>
				</NextIntlClientProvider>
			</body>
		</html>
	);
}
