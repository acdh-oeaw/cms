import { expect, test } from "bun:test";

import {
	getConfirmationMessage,
	getLanguageMenuLabel,
	getTranslationProgress,
} from "../src/admin/shared/messages.ts";
import { getEditorLanguages } from "../src/editor/public.ts";
import { groupIssues } from "../src/editor/form.ts";

const locales = {
	en: { label: "English" },
	de: { label: "Deutsch" },
	fr: { label: "Français" },
};

function createState(showIssues: boolean) {
	return {
		locale: "en",
		entryLocales: ["en", "de"],
		issues: groupIssues([{ path: "translations.de.title", reason: { code: "required" } }]),
		showIssues,
	};
}

test("languages have a status, and other ones can be copied from", () => {
	const languages = getEditorLanguages(createState(false), locales);

	expect(languages).toMatchObject({
		items: [
			{ id: "en", isSelected: true, status: undefined },
			{ id: "de", isSelected: false, status: "incomplete" },
			{ id: "fr", isSelected: false, status: "not-translated" },
		],
		selected: { id: "en", label: "English" },
		isMissing: false,
		hasOtherIssues: false,
		canRemove: true,
		others: [{ id: "de", label: "Deutsch" }],
	});
	expect(getTranslationProgress(languages)).toBe("2 of 3");
});

test("issues in other languages are pointed out after trying to publish", () => {
	const languages = getEditorLanguages(createState(true), locales);

	expect(languages.items[1]!.status).toBe("needs-fixing");
	expect(getLanguageMenuLabel(languages)).toBe(
		"Language: English, translated to 2 of 3 languages, other languages need fixing",
	);
});

test("the only translation cannot be removed", () => {
	const state = { ...createState(false), entryLocales: ["en"] };

	expect(getEditorLanguages(state, locales).canRemove).toBe(false);
	expect(getEditorLanguages({ ...state, locale: "fr" }, locales)).toMatchObject({
		isMissing: true,
		canRemove: false,
	});
});

test("says what else is published with one language", () => {
	const editor = {
		descriptor: { label: "News" },
		isPublished: true,
		locale: "de",
		title: "Hello",
		getSharedChanges: () => ({ sharedChanges: ["Date"], hasNewSections: true }),
	} as unknown as Parameters<typeof getConfirmationMessage>[1];

	expect(getConfirmationMessage({ type: "publish-locale" }, editor, locales)).toEqual({
		title: "Publish only Deutsch?",
		description:
			"Changes to other languages stay in the draft. These changes are for all languages, and are published too: Date. New sections are published in all languages.",
		action: "Publish Deutsch",
	});
});
