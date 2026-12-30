import {
	type Brand,
	type NavigationLink,
	type PageResult,
	getCurrentRoute,
	getNavigation,
	loadCollection,
	loadDashboard,
	loadEntry,
	loadLogin,
	loadMediaEntry,
	loadMediaLibrary,
	loadNewEntry,
	loadSingleton,
} from "../admin/pages-public.ts";
import type { Session } from "../auth/sessions.ts";
import type { Cms } from "../cms.ts";

export interface AdminPageOptions {
	brand: Brand;
	navigation: ReadonlyArray<NavigationLink>;
}

/** Adds which view shows the props. */
async function withView<const TView extends string, TProps>(
	view: TView,
	result: PageResult<TProps> | Promise<PageResult<TProps>>,
) {
	const page = await result;

	return page.type === "ok" ? { ...page, view } : page;
}

function decode(segment: string): string | undefined {
	try {
		return decodeURIComponent(segment);
	} catch {
		return undefined;
	}
}

function loadView(cms: Cms, session: Session | undefined, url: URL, brand: Brand) {
	const segments = url.pathname
		.split("/")
		.filter((segment) => segment !== "")
		.slice(1)
		.map(decode);
	const [section, name, ...rest] = segments;
	const [action, id] = rest;

	if (segments.includes(undefined)) {
		return { type: "not-found" } as const;
	}

	if (section == null) {
		return withView("dashboard", loadDashboard(cms, session));
	}

	if (section === "login" && name == null) {
		return withView("login", loadLogin(cms, session, { brand, searchParams: url.searchParams }));
	}

	if (section === "media" && name == null) {
		return withView("media-library", loadMediaLibrary(cms, session));
	}

	if (section === "media" && name != null && rest.length === 0) {
		return withView("media-entry", loadMediaEntry(cms, session, { id: name }));
	}

	if (section === "singletons" && name != null && rest.length === 0) {
		return withView("editor", loadSingleton(cms, session, { singleton: name }));
	}

	if (section === "collections" && name != null) {
		if (rest.length === 0) {
			const locale = url.searchParams.get("locale");

			return withView("collection", loadCollection(cms, session, { collection: name, locale }));
		}

		if (rest.length === 1 && action === "new") {
			return withView("editor", loadNewEntry(cms, session, { collection: name }));
		}

		if (rest.length === 2 && action === "entries") {
			return withView("editor", loadEntry(cms, session, { collection: name, id: id! }));
		}
	}

	return { type: "not-found" } as const;
}

/** The navigation next to all pages but the one for signing in. */
export function loadAdminNavigation(
	cms: Cms,
	session: Session,
	url: URL,
	{ brand, navigation: links }: AdminPageOptions,
) {
	const navigation = getNavigation(cms, { brand, links, userName: session.identity.name });

	return { ...navigation, currentRoute: getCurrentRoute(navigation.sections, url.pathname) };
}

export type AdminNavigation = ReturnType<typeof loadAdminNavigation>;

/**
 * Loads the data for a page of the admin ui, by its url. Without a session, all pages but the one for signing in are
 * redirects to that.
 */
export async function loadAdminPage(
	cms: Cms,
	session: Session | undefined,
	url: URL,
	options: AdminPageOptions,
) {
	const { brand } = options;
	const page = await loadView(cms, session, url, brand);

	if (page.type !== "ok") {
		return page;
	}

	if (session == null) {
		return { ...page, brand, navigation: undefined };
	}

	return { ...page, brand, navigation: loadAdminNavigation(cms, session, url, options) };
}

export type AdminPageResult = Awaited<ReturnType<typeof loadAdminPage>>;

export type AdminPage = Extract<AdminPageResult, { type: "ok" }>;
