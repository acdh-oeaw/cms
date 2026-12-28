import type { ReactNode } from "react";

import { Badge } from "./ui/badge.tsx";
import { TextLink } from "./ui/text.tsx";
import type { UsageSummary } from "../../summaries.ts";
import { getEntryUrl } from "../shared/urls.ts";

export function UsageList(props: {
	usages: ReadonlyArray<UsageSummary>;
	/** Where leaving the page would lose changes. */
	openInNewTab?: boolean;
}): ReactNode {
	const { usages, openInNewTab = false } = props;

	return (
		<ul className="cms:flex cms:flex-col cms:gap-1 cms:text-sm/6" role="list">
			{usages.map((usage) => {
				const href = getEntryUrl(usage.target);

				return (
					<li key={href} className="cms:flex cms:flex-wrap cms:items-center cms:gap-2">
						<TextLink href={href} target={openInNewTab ? "_blank" : undefined}>
							{usage.label}
						</TextLink>
						{usage.isDraft && <Badge intent="secondary">Draft</Badge>}
					</li>
				);
			})}
		</ul>
	);
}
