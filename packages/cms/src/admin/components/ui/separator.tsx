import type { ReactNode } from "react";
import { Separator as Divider, type SeparatorProps } from "react-aria-components/Separator";

import { twMerge } from "./class-names.ts";

export function Separator({
	orientation = "horizontal",
	className,
	...props
}: SeparatorProps): ReactNode {
	return (
		<Divider
			orientation={orientation}
			className={twMerge(
				"cms:shrink-0 cms:border-0 cms:bg-border cms:forced-colors:bg-[ButtonBorder]",
				orientation === "horizontal"
					? "cms:block-px cms:inline-full"
					: "cms:block-full cms:inline-px",
				className,
			)}
			{...props}
		/>
	);
}
