import type { ReactNode } from "react";
import { Keyboard as KeyboardPrimitive } from "react-aria-components/Keyboard";

import { twMerge } from "./class-names.ts";

export function Keyboard({
	className,
	...props
}: React.ComponentProps<typeof KeyboardPrimitive>): ReactNode {
	return (
		<KeyboardPrimitive
			data-slot="keyboard"
			className={twMerge(
				"cms:hidden cms:font-mono cms:text-[0.80rem] cms:text-current/60 cms:group-hover:text-fg cms:group-focus:text-fg cms:group-focus:opacity-90 cms:group-disabled:opacity-50 cms:lg:inline cms:forced-colors:group-focus:text-[HighlightText]",
				className,
			)}
			{...props}
		/>
	);
}
