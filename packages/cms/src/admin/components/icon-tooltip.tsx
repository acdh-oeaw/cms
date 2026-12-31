import type { ReactNode } from "react";

import { Tooltip, TooltipContent } from "./ui/tooltip.tsx";

/** Shows what a button with only an icon does. The button needs the same text as its `aria-label`. */
export function IconTooltip(props: { label: string; children: ReactNode }): ReactNode {
	const { label, children } = props;

	return (
		<Tooltip>
			{children}
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}
