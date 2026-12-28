import type { Cms } from "../cms.ts";
import { mediaCollectionName } from "../shared/media-collection.ts";
import type { Brand, Navigation, NavigationLink, NavigationSection } from "./shared/options.ts";

/** The navigation of the admin ui, which is serialisable. For the current item, see `getCurrentRoute()`. */
export function getNavigation(
	cms: Cms,
	params: {
		brand: Brand;
		links: ReadonlyArray<NavigationLink>;
		userName?: string;
	},
): Navigation {
	const { brand, links, userName } = params;

	const singletons = Object.entries(cms.config.singletons);

	const sections: Array<NavigationSection> = [
		{
			id: "home",
			items: [
				{ href: "/admin", page: "dashboard", icon: "dashboard" },
				...links.map((link) => {
					return { href: link.href, label: link.label, icon: link.icon ?? ("link" as const) };
				}),
			],
		},
		{
			id: "content",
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
			items: [{ href: "/admin/media", page: "media", icon: "media" }],
		},
	];

	if (singletons.length > 0) {
		sections.push({
			id: "site",
			items: singletons.map(([name, singleton]) => {
				return { href: `/admin/singletons/${name}`, label: singleton.label, icon: "singleton" };
			}),
		});
	}

	return { brand, sections, userName };
}
