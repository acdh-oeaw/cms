import type { Locales } from "../schema/config.ts";
import { getPathLocale } from "../schema/translations.ts";
import type { EntryEditorState } from "./entry-editor.ts";

/** `needs-fixing` once issues are shown, i.e. after trying to publish. */
export type LanguageStatus = "incomplete" | "needs-fixing" | "not-translated";

/** What a menu shows to switch the language which is edited. */
export interface EditorLanguages {
	items: ReadonlyArray<{
		id: string;
		label: string;
		isSelected: boolean;
		status: LanguageStatus | undefined;
	}>;
	selected: { id: string; label: string };
	/** Whether the entry is not translated to the selected language yet, i.e. has no fields for it. */
	isMissing: boolean;
	/** Whether there are issues in a language which is not shown. */
	hasOtherIssues: boolean;
	/** How many languages the entry is translated to. */
	translated: number;
	/** Without any translation, the entry would not be shown anywhere. */
	canRemove: boolean;
	/** Other translations, to copy from, or compare with. */
	others: ReadonlyArray<{ id: string; label: string }>;
}

/** Only call it for entries with translated fields, see `isTranslatable()`. */
export function getEditorLanguages(
	state: Pick<EntryEditorState, "entryLocales" | "issues" | "showIssues"> & { locale: string },
	locales: Locales,
): EditorLanguages {
	const { entryLocales, issues, locale, showIssues } = state;
	const withIssues = new Set([...issues.keys()].map((path) => getPathLocale(path)));

	const items = Object.entries(locales).map(([id, { label }]) => {
		const status: LanguageStatus | undefined =
			showIssues && withIssues.has(id)
				? "needs-fixing"
				: !entryLocales.includes(id)
					? "not-translated"
					: withIssues.has(id)
						? "incomplete"
						: undefined;

		return { id, label, isSelected: id === locale, status };
	});

	return {
		items,
		selected: { id: locale, label: locales[locale]!.label },
		isMissing: !entryLocales.includes(locale),
		hasOtherIssues: items.some((item) => !item.isSelected && item.status === "needs-fixing"),
		translated: entryLocales.length,
		canRemove: entryLocales.length > 1 && entryLocales.includes(locale),
		others: entryLocales
			.filter((id) => id !== locale)
			.map((id) => {
				return { id, label: locales[id]!.label };
			}),
	};
}
