import type { ReactNode } from "react";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import { ToggleButton, type ToggleButtonProps } from "react-aria-components/ToggleButton";
import type { VariantProps } from "tailwind-variants";

import { tv, twMerge } from "./class-names.ts";

export const toggleStyles = tv({
	base: [
		"cms:[--toggle-icon-active:var(--secondary-fg)] cms:[--toggle-icon:color-mix(in_oklab,var(--secondary-fg)_50%,var(--secondary))]",
		"cms:relative cms:isolate cms:inline-flex cms:items-center cms:justify-center cms:border cms:font-medium",
		"cms:focus-visible:ring-2 cms:focus-visible:ring-offset-3 cms:focus-visible:ring-offset-bg cms:focus-visible:outline cms:focus-visible:outline-offset-2",
		"cms:*:[svg]:-mx-0.5 cms:*:[svg]:my-0.5 cms:*:[svg]:shrink-0 cms:*:[svg]:self-center cms:*:[svg]:text-(--toggle-icon) cms:sm:*:[svg]:my-1",
		"cms:focus-visible:*:[svg]:text-(--toggle-icon-active)",
		"cms:selected:*:[svg]:text-(--toggle-icon-active)",
		"cms:hover:*:[svg]:text-(--toggle-icon-active)",
		"cms:forced-colors:[--toggle-icon:ButtonText] cms:forced-colors:hover:[--toggle-icon:ButtonText] cms:*:[svg]:-mx-0.5 cms:*:[svg]:shrink-0 cms:*:[svg]:self-center cms:*:[svg]:text-(--toggle-icon) cms:hover:*:[svg]:text-(--toggle-icon-active)/90 cms:focus-visible:*:[svg]:text-(--toggle-icon-active)/80 cms:pressed:*:[svg]:text-(--toggle-icon-active)",
		"cms:forced-colors:[--toggle-icon:ButtonText] cms:forced-colors:hover:[--toggle-icon:ButtonText]",
	],
	variants: {
		intent: {
			outline: [
				"cms:bg-transparent cms:ring-secondary-fg/25 cms:outline-secondary-fg cms:hover:bg-secondary cms:selected:bg-secondary",
			],
			plain: [
				"cms:border-transparent cms:bg-transparent cms:ring-secondary-fg/25 cms:outline-secondary-fg cms:hover:bg-secondary cms:selected:bg-secondary",
			],
		},
		size: {
			xs: [
				"cms:gap-x-1.5 cms:px-[calc(--spacing(3)-1px)] cms:py-[calc(--spacing(1.5)-1px)] cms:text-sm cms:min-block-8 cms:sm:px-2 cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-xs/4 cms:sm:min-block-7",
				"cms:*:[svg]:-mx-px cms:*:[svg]:block-3.5 cms:*:[svg]:inline-3.5 cms:sm:*:[svg]:block-3 cms:sm:*:[svg]:inline-3",
			],
			sm: [
				"cms:gap-x-1.5 cms:px-3 cms:py-[calc(--spacing(2)-1px)] cms:min-block-9 cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/5 cms:sm:min-block-8",
				"cms:*:[svg]:block-4.5 cms:*:[svg]:inline-4.5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
			],
			md: [
				"cms:gap-x-2 cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:min-block-10 cms:sm:px-3 cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/6 cms:sm:min-block-9",
				"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
			],
			lg: [
				"cms:gap-x-2 cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(3)-1px)] cms:min-block-10 cms:sm:px-3 cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/7 cms:sm:min-block-9",
				"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4.5 cms:sm:*:[svg]:inline-4.5",
			],
			"sq-xs": [
				"cms:touch-target cms:shrink-0 cms:block-8 cms:inline-8 cms:sm:block-7 cms:sm:inline-7",
				"cms:*:[svg]:block-3.5 cms:*:[svg]:inline-3.5 cms:sm:*:[svg]:block-3 cms:sm:*:[svg]:inline-3",
			],
			"sq-sm": [
				"cms:touch-target cms:shrink-0 cms:block-10 cms:inline-10 cms:sm:block-8 cms:sm:inline-8",
				"cms:*:[svg]:block-4.5 cms:*:[svg]:inline-4.5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
			],
			"sq-md": [
				"cms:touch-target cms:shrink-0 cms:block-11 cms:inline-11 cms:sm:block-9 cms:sm:inline-9",
				"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4.5 cms:sm:*:[svg]:inline-4.5",
			],
			"sq-lg": [
				"cms:touch-target cms:shrink-0 cms:block-12 cms:inline-12 cms:sm:block-10 cms:sm:inline-10",
				"cms:*:[svg]:block-6 cms:*:[svg]:inline-6 cms:sm:*:[svg]:block-5 cms:sm:*:[svg]:inline-5",
			],
		},
		isCircle: {
			true: "cms:rounded-full",
			false: "cms:rounded-[calc(var(--cms-radius-lg)-1px)]",
		},
		isDisabled: {
			true: "cms:border-0 cms:opacity-50 cms:forced-colors:text-[GrayText]",
		},
	},
	defaultVariants: {
		intent: "plain",
		size: "md",
		isCircle: false,
	},
});

export interface ToggleProps extends ToggleButtonProps, VariantProps<typeof toggleStyles> {
	ref?: React.Ref<HTMLButtonElement>;
}
export function Toggle({
	className,
	size,
	intent,
	isCircle,
	ref,
	...props
}: ToggleProps): ReactNode {
	return (
		<ToggleButton
			ref={ref}
			className={composeRenderProps(className, (className, renderProps) =>
				twMerge(
					toggleStyles({
						...renderProps,
						isCircle,
						size,
						intent,
						className,
					}),
				),
			)}
			{...props}
		/>
	);
}
