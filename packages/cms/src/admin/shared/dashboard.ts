import { mediaCollectionName } from "../../shared/media-collection.ts";
import type { DashboardProps } from "../page-props.ts";
import { getEntryCount } from "./messages.ts";
import type { NavigationIcon } from "./options.ts";

/** What the dashboard shows besides the drafts, without any ui, and for any framework. */
export interface Dashboard {
	/** Collections, and singletons. */
	items: ReadonlyArray<{
		href: string;
		label: string;
		description: string;
		icon: NavigationIcon;
	}>;
	/** How many drafts wait for a review. */
	reviewCount: number;
}

export function getDashboard(props: DashboardProps): Dashboard {
	return {
		items: [
			...props.collections.map((collection) => {
				return {
					href: collection.href,
					label: collection.label,
					description: getEntryCount(collection.count),
					icon:
						collection.name === mediaCollectionName ? ("media" as const) : ("collection" as const),
				};
			}),
			...props.singletons.map((singleton) => {
				return {
					href: `/admin/singletons/${singleton.name}`,
					label: singleton.label,
					description: "Page",
					icon: "singleton" as const,
				};
			}),
		],
		reviewCount: props.drafts.filter((draft) => draft.review?.status === "requested").length,
	};
}
