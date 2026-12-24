import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { notFound } from "next/navigation";
import * as rootParams from "next/root-params";

import de from "../../messages/de-AT.json";
import en from "../../messages/en-GB.json";
import { type Locale, routing } from "./routing.ts";

type Messages = typeof en;

/** Texts of the app itself. Content is translated in the cms. */
const messages: Record<Locale, Messages> = { "en-GB": en, "de-AT": de };

declare module "next-intl" {
	interface AppConfig {
		Locale: Locale;
		Messages: Messages;
	}
}

/**
 * The locale of the current page, from its url. Root params can be read in any server component, also with
 * `"use cache"`: the locale is then part of the cache key. In route handlers, a locale must be passed explicitly.
 */
export default getRequestConfig(async (params) => {
	const locale = params.locale ?? (await rootParams.locale());

	/** The proxy redirects unknown locales, but does not run for urls which look like files. */
	if (!hasLocale(routing.locales, locale)) {
		notFound();
	}

	return { locale, messages: messages[locale], timeZone: "Europe/Vienna" };
});
