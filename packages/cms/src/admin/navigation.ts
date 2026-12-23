import type { Cms } from "../cms.ts";
import { mediaCollectionName } from "../media/collection.ts";
import { isPathWithin } from "../request.ts";
import type { AdminNavigationProps, NavigationSection } from "./components/admin-navigation.tsx";
import type { Brand, NavigationLink } from "./options.ts";

/** Props for `AdminNavigation`, which are serialisable. */
export function getNavigation(
	cms: Cms,
	params: {
		brand: Brand;
		links: ReadonlyArray<NavigationLink>;
		pathname: string;
		userName?: string;
	},
): AdminNavigationProps {
	const { brand, links, pathname, userName } = params;

	const singletons = Object.entries(cms.config.singletons);

	const sections: Array<NavigationSection> = [
		{
			id: "home",
			items: [
				{ href: "/admin", label: "Dashboard", icon: "dashboard" },
				...links.map((link) => {
					return { href: link.href, label: link.label, icon: link.icon ?? ("link" as const) };
				}),
			],
		},
		{
			id: "content",
			title: "Content",
			items: Object.entries(cms.config.collections)
				.filter(([name]) => name !== mediaCollectionName)
				.map(([name, collection]) => {
					return {
						href: `/admin/collections/${name}`,
						label: collection.label,
						icon: "collection",
					};
				}),
		},
		{
			id: "media",
			title: "Assets",
			items: [{ href: "/admin/media", label: "Media library", icon: "media" }],
		},
	];

	if (singletons.length > 0) {
		sections.push({
			id: "site",
			title: "Site",
			items: singletons.map(([name, singleton]) => {
				return { href: `/admin/singletons/${name}`, label: singleton.label, icon: "singleton" };
			}),
		});
	}

	/** The deepest navigation item containing the current page - e.g. the collection for one of its entries. */
	const currentRoute =
		sections
			.flatMap((section) => section.items.map((item) => item.href))
			.filter((href) => isPathWithin(pathname, href))
			.toSorted((a, b) => b.length - a.length)[0] ?? null;

	return { brand, sections, currentRoute, userName };
}
