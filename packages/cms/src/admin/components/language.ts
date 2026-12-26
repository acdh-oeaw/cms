import { createContext } from "react";

import type { LocaleOptions } from "../../schema/config.ts";

export interface TextLanguage {
	lang: string;
	dir: "ltr" | "rtl";
}

/**
 * The language of what is entered in translated fields, for spell checking, screen readers, and the direction of text. Set
 * on inputs only, since everything around them, e.g. their labels, is in English. `undefined` for all other fields.
 */
export const TextLanguageContext = createContext<TextLanguage | undefined>(undefined);

/** Not `Intl.Locale.prototype.getTextInfo()`, which some browsers lack. */
const rtlScripts = new Set([
	"Adlm",
	"Arab",
	"Hebr",
	"Mand",
	"Nkoo",
	"Rohg",
	"Samr",
	"Syrc",
	"Thaa",
]);

/** Names of locales are up to the app, so without a `lang`, they may not be language tags. */
export function getTextLanguage(name: string, options: LocaleOptions): TextLanguage | undefined {
	try {
		const locale = new Intl.Locale(options.lang ?? name.replaceAll("_", "-"));
		const { script } = locale.maximize();

		return {
			lang: locale.toString(),
			dir: script != null && rtlScripts.has(script) ? "rtl" : "ltr",
		};
	} catch {
		return undefined;
	}
}
