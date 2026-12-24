import type { ReactNode } from "react";
import {
	Link as LinkPrimitive,
	type LinkProps as LinkPrimitiveProps,
} from "react-aria-components/Link";

import { cx } from "./primitive.ts";

export interface LinkProps extends LinkPrimitiveProps {
	ref?: React.RefObject<HTMLAnchorElement>;
}

export function Link({ className, ref, ...props }: LinkProps): ReactNode {
	return (
		<LinkPrimitive
			ref={ref}
			className={cx(
				"cms:font-medium cms:text-(--text)",
				"cms:outline-0 cms:outline-offset-2 cms:focus-visible:outline-2 cms:focus-visible:outline-ring cms:forced-colors:outline-[Highlight]",
				"cms:disabled:cursor-default cms:disabled:opacity-50 cms:forced-colors:disabled:text-[GrayText]",
				"href" in props && "cms:cursor-pointer",
				className,
			)}
			{...props}
		/>
	);
}
