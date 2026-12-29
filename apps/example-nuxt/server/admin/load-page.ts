import type { Session } from "@acdh-oeaw/cms";
import {
	type Brand,
	type EditorProps,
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
} from "@acdh-oeaw/cms/admin/pages";

import type { ArrayField, BlocksField, Field, Fields, ObjectField } from "@acdh-oeaw/cms/schema";

import { cms } from "../cms/server.ts";

const brand: Brand = { name: "Example CMS", logo: "/logo.svg", icon: "/logo.svg" };

/** What the editor in vue can edit already. Rich text, and images need the one in react. */
const vueFields = new Set([
	"boolean",
	"date",
	"datetime",
	"email",
	"multiSelect",
	"number",
	"reference",
	"select",
	"text",
	"textarea",
	"url",
]);

function isVueField(field: Field): boolean {
	switch (field.kind) {
		case "array": {
			return isVueField((field as ArrayField).item);
		}

		case "blocks": {
			return Object.values((field as BlocksField).blocks).every(
				(block) => hasVueFields(block.fields) && hasVueFields(block.translatedFields),
			);
		}

		case "object": {
			return hasVueFields((field as ObjectField).fields);
		}

		default: {
			return vueFields.has(field.kind);
		}
	}
}

function hasVueFields(fields: Fields = {}): boolean {
	return Object.values(fields).every(isVueField);
}

/** The editor in vue has no reviews yet, so contributors, who need to request them, use the one in react as well. */
function hasVueEditor({ target, canPublish, review }: EditorProps): boolean {
	const { collections, singletons } = cms.config;
	const { fields, translatedFields }: { fields: Fields; translatedFields?: Fields } =
		target.kind === "collection"
			? collections[target.collection as keyof typeof collections]
			: singletons[target.singleton as keyof typeof singletons];

	return canPublish && review == null && hasVueFields(fields) && hasVueFields(translatedFields);
}

async function withEditor(result: Promise<PageResult<EditorProps>>) {
	const page = await result;

	if (page.type !== "ok") {
		return page;
	}

	return hasVueEditor(page.props)
		? { ...page, view: "editor" as const }
		: { ...page, view: "react-editor" as const };
}

/** Adds which view shows the props. */
async function withView<const TView extends string, TProps>(
	view: TView,
	result: PageResult<TProps> | Promise<PageResult<TProps>>,
) {
	const page = await result;

	return page.type === "ok" ? { ...page, view } : page;
}

function loadView(session: Session | undefined, url: URL) {
	const [section, name, ...rest] = url.pathname
		.split("/")
		.filter((segment) => segment !== "")
		.slice(1)
		.map(decodeURIComponent);
	const [action, id] = rest;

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
		return withEditor(loadSingleton(cms, session, { singleton: name }));
	}

	if (section === "collections" && name != null) {
		if (rest.length === 0) {
			const locale = url.searchParams.get("locale");

			return withView("collection", loadCollection(cms, session, { collection: name, locale }));
		}

		if (rest.length === 1 && action === "new") {
			return withEditor(loadNewEntry(cms, session, { collection: name }));
		}

		if (rest.length === 2 && action === "entries") {
			return withEditor(loadEntry(cms, session, { collection: name, id: id! }));
		}
	}

	return { type: "not-found" } as const;
}

/**
 * Loads the data for a page of the admin ui, by its url. Without a session, all pages but the one for signing in are
 * redirects to that.
 */
export async function loadAdminPage(session: Session | undefined, url: URL) {
	const page = await loadView(session, url);

	if (page.type !== "ok") {
		return page;
	}

	if (session == null) {
		return { ...page, brand, navigation: undefined };
	}

	const navigation = getNavigation(cms, { brand, links: [], userName: session.identity.name });

	return {
		...page,
		brand,
		navigation: {
			...navigation,
			currentRoute: getCurrentRoute(navigation.sections, url.pathname),
		},
	};
}

export type AdminPage = Extract<Awaited<ReturnType<typeof loadAdminPage>>, { type: "ok" }>;
