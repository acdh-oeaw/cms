import type { ReactNode } from "react";

import { tv, twMerge } from "./class-names.ts";
import { Link } from "./link.tsx";
import { cx } from "./primitive.ts";

export function Text({ className, ...props }: React.ComponentPropsWithoutRef<"p">): ReactNode {
	return (
		<p
			data-slot="text"
			{...props}
			className={twMerge("cms:text-base/6 cms:text-muted-fg cms:sm:text-sm/6", className)}
		/>
	);
}

export const textLinkStyles = tv({
	base: "cms:text-primary-subtle-fg cms:decoration-primary-subtle-fg/50 cms:hover:underline cms:hover:decoration-primary-subtle-fg cms:has-data-[slot=icon]:inline-flex cms:has-data-[slot=icon]:items-center cms:has-data-[slot=icon]:gap-x-1",
});

export function TextLink({
	className,
	...props
}: React.ComponentPropsWithoutRef<typeof Link>): ReactNode {
	return <Link {...props} className={cx(textLinkStyles(), className)} />;
}

export function Strong({
	className,
	...props
}: React.ComponentPropsWithoutRef<"strong">): ReactNode {
	return <strong {...props} className={twMerge("cms:font-medium", className)} />;
}

export function Code({ className, ...props }: React.ComponentPropsWithoutRef<"code">): ReactNode {
	return (
		<code
			{...props}
			className={twMerge(
				"cms:rounded-sm cms:border cms:bg-muted cms:px-0.5 cms:text-sm cms:font-medium cms:sm:text-[0.8125rem]",
				className,
			)}
		/>
	);
}
