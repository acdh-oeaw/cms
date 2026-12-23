import { isPathWithin } from "../request.ts";
import type { NavigationSection } from "./components/admin-navigation.tsx";

/** The deepest navigation item containing the current page - e.g. the collection for one of its entries. */
export function getCurrentRoute(
	sections: ReadonlyArray<NavigationSection>,
	pathname: string,
): string | null {
	return (
		sections
			.flatMap((section) => section.items.map((item) => item.href))
			.filter((href) => isPathWithin(pathname, href))
			.toSorted((a, b) => b.length - a.length)[0] ?? null
	);
}
