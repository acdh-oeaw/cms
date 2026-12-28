/** How the admin ui looks, independent of the framework. */

export interface Brand {
	/** Shown in the navigation, on the sign-in page, and in page titles. */
	name: string;
	/** The url of a square image, e.g. `/logo.svg`. */
	logo?: string;
	/** The url of the favicon. */
	icon?: string;
}

/** A page of the app itself, e.g. `/admin/analytics`. Pages below `/admin` are only shown to signed-in users. */
export interface NavigationLink {
	href: string;
	label: string;
	icon?: NavigationIcon;
}

/** Names, since props passed from the server must be serialisable. */
export type NavigationIcon =
	"analytics" | "collection" | "dashboard" | "link" | "media" | "singleton";

/** Either has the label of a collection, singleton, or link, or is a `page` of the admin ui, which has its own name. */
export type NavigationItem = { href: string; icon: NavigationIcon } & (
	{ label: string; page?: undefined } | { label?: undefined; page: "dashboard" | "media" }
);

export interface NavigationSection {
	id: "content" | "home" | "media" | "site";
	items: Array<NavigationItem>;
}

export interface Navigation {
	brand: Brand;
	sections: Array<NavigationSection>;
	userName?: string;
}
