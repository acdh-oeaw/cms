import type { ComponentProps, ReactNode } from "react";

import { type ButtonProps, buttonStyles } from "./ui/button.tsx";

export interface LinkButtonProps extends ComponentProps<"a"> {
	href: string;
	intent?: ButtonProps["intent"];
	size?: ButtonProps["size"];
}

/** A link which looks like a button. */
export function LinkButton(props: LinkButtonProps): ReactNode {
	const { intent, size, className, children, ...rest } = props;

	return (
		<a {...rest} className={buttonStyles({ intent, size, className })}>
			{children}
		</a>
	);
}
