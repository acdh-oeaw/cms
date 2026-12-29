import type { AdminPage } from "../../server/admin/load-page.ts";

export type AdminNavigation = NonNullable<AdminPage["navigation"]>;

/** Pages which are still rendered with the react components, since they have an editor, or uploads. */
export type ReactPage = Extract<AdminPage, { view: "editor" | "media-entry" | "media-library" }>;

export function isReactPage(page: AdminPage): page is ReactPage {
	return page.view === "editor" || page.view === "media-entry" || page.view === "media-library";
}
