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

export interface NavigationItem {
	href: string;
	label: string;
	icon: NavigationIcon;
}

export interface NavigationSection {
	id: string;
	/** Omitted for the first section, e.g. the dashboard link. */
	title?: string;
	items: Array<NavigationItem>;
}

export interface Navigation {
	brand: Brand;
	sections: Array<NavigationSection>;
	userName?: string;
}
