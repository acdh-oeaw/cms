import type { AdminOptions } from "@acdh-oeaw/cms/next/admin";

export const options: AdminOptions = {
	brand: { name: "Example CMS", logo: "/logo.svg", icon: "/logo.svg" },
	/** See `src/app/(admin)/admin/board`, and `src/app/(admin)/admin/statistics`. */
	navigation: [
		{ href: "/admin/board", label: "Board" },
		{ href: "/admin/statistics", label: "Statistics" },
	],
};
