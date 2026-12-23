import type { Cms } from "../cms.ts";
import { mediaCollectionName } from "../media/collection.ts";
import type { AdminNavigationProps, NavigationSection } from "./components/admin-navigation.tsx";
import type { Brand, NavigationLink } from "./options.ts";

/** Props for `AdminNavigation`, which are serialisable. For the `currentRoute`, see `getCurrentRoute()`. */
export function getNavigation(
	cms: Cms,
	params: {
		brand: Brand;
		links: ReadonlyArray<NavigationLink>;
		userName?: string;
	},
): Omit<AdminNavigationProps, "currentRoute"> {
	const { brand, links, userName } = params;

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

	return { brand, sections, userName };
}
