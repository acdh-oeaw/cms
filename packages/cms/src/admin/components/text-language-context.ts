import { createContext } from "react";

import type { TextLanguage } from "../../editor/language.ts";

/**
 * The language of what is entered in translated fields, for spell checking, screen readers, and the direction of text. Set
 * on inputs only, since everything around them, e.g. their labels, is in English. `undefined` for all other fields.
 */
export const TextLanguageContext = createContext<TextLanguage | undefined>(undefined);
