import type { ReactNode } from "react";

import { twMerge } from "./class-names.ts";

type HeadingType = { level?: 1 | 2 | 3 | 4 } & React.ComponentPropsWithoutRef<
	"h1" | "h2" | "h3" | "h4"
>;

interface HeadingProps extends HeadingType {
	className?: string | undefined;
}

const Heading = ({ className, level = 1, ...props }: HeadingProps): ReactNode => {
	const Element: `h${typeof level}` = `h${level}`;
	return (
		<Element
			className={twMerge(
				"cms:font-display cms:font-semibold cms:tracking-tight cms:text-fg",
				level === 1 && "cms:text-xl/8 cms:sm:text-2xl/8",
				level === 2 && "cms:text-lg/6 cms:sm:text-xl/8",
				level === 3 && "cms:text-base/6 cms:sm:text-lg/6",
				level === 4 && "cms:text-base/6",
				className,
			)}
			{...props}
		/>
	);
};

export type { HeadingProps };
export { Heading };
