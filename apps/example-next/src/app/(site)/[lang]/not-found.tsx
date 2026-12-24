import { lang } from "next/root-params";
import type { ReactNode } from "react";

import { defaultLocale, getLocaleByPrefix } from "../../../i18n/locales.ts";
import { messages } from "../../../i18n/messages.ts";

/** Also shown for unknown languages, so this must not use `getLocale()`. */
export default async function NotFoundPage(): Promise<ReactNode> {
	const t = messages[getLocaleByPrefix(await lang()) ?? defaultLocale];

	return (
		<>
			<h1>{t.notFound}</h1>
			<p>{t.notFoundText}</p>
		</>
	);
}
