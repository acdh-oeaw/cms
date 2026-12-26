import * as v from "valibot";

import type { AnyCollection, AnySingleton } from "./config.ts";
import { getPathLocale, isTranslatable, removeTranslation } from "./translations.ts";

/** Drafts can be incomplete, and are only validated in full before they are published. Safe to import in the browser. */

/**
 * Whether an issue is something left to do, e.g. an empty field, a text which is too short, or half of a url. Not values
 * of a wrong type, which the editor never sends, and links in rich text, which may be unsafe.
 */
export function isAllowedInDraft(issue: v.BaseIssue<unknown>): boolean {
	const keys = issue.path?.map((item) => item.key) ?? [];

	if (keys.at(-1) === "href" && keys.includes("marks")) {
		return false;
	}

	return (
		issue.kind === "validation" ||
		issue.input == null ||
		issue.input === "" ||
		/** Of an empty number field. */
		Number.isNaN(issue.input)
	);
}

/**
 * The data of a draft as it can be shown in a preview: without the translations which are incomplete, as if the entry was
 * not translated to these languages. `undefined` if anything else is incomplete.
 */
export function getPreviewData(descriptor: AnyCollection | AnySingleton, data: unknown): unknown {
	const result = v.safeParse(descriptor.schema, data);

	if (result.success) {
		return result.output;
	}

	const locales = new Set(result.issues.map((issue) => getPathLocale(v.getDotPath(issue) ?? "")));

	if (!isTranslatable(descriptor) || locales.has(undefined)) {
		return undefined;
	}

	let complete = data;

	for (const locale of locales) {
		complete = removeTranslation(descriptor, complete, locale!);
	}

	/** Some issues are only found once there are no others. Each time, there are fewer translations. */
	return getPreviewData(descriptor, complete);
}
