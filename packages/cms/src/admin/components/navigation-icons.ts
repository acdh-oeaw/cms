import {
	ChartColumn,
	FileText,
	Image,
	LayoutDashboard,
	Link,
	type LucideIcon,
	PanelsTopLeft,
} from "lucide-react";

import type { NavigationIcon } from "../shared/options.ts";

export const navigationIcons: Readonly<Record<NavigationIcon, LucideIcon>> = {
	dashboard: LayoutDashboard,
	analytics: ChartColumn,
	collection: FileText,
	link: Link,
	media: Image,
	singleton: PanelsTopLeft,
};
