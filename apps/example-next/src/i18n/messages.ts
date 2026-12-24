import type { Locale } from "./locales.ts";

/** Texts of the app itself. Content is translated in the cms. */
const en = {
	about: "About",
	admin: "Admin",
	events: "Events",
	home: "Home",
	important: "Important",
	languages: "Languages",
	news: "News",
	note: "Note",
	notFound: "Page not found",
	notFoundText: "This page does not exist.",
	notTranslated: "Not available in English",
	notTranslatedText: "This page is only available in:",
	results: (count: number) => `${String(count)} ${count === 1 ? "result" : "results"}`,
	search: "Search",
	upcomingEvents: "Upcoming events",
};

export type Messages = typeof en;

const de: Messages = {
	about: "Über uns",
	admin: "Verwaltung",
	events: "Veranstaltungen",
	home: "Startseite",
	important: "Wichtig",
	languages: "Sprachen",
	news: "Neuigkeiten",
	note: "Hinweis",
	notFound: "Seite nicht gefunden",
	notFoundText: "Diese Seite gibt es nicht.",
	notTranslated: "Nicht auf Deutsch verfügbar",
	notTranslatedText: "Diese Seite gibt es nur auf:",
	results: (count) => `${String(count)} ${count === 1 ? "Ergebnis" : "Ergebnisse"}`,
	search: "Suche",
	upcomingEvents: "Kommende Veranstaltungen",
};

export const messages: Record<Locale, Messages> = { "en-GB": en, "de-AT": de };
