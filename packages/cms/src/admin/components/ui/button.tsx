import type { ReactNode } from "react";
import {
	Button as ButtonPrimitive,
	type ButtonProps as ButtonPrimitiveProps,
} from "react-aria-components/Button";
import type { VariantProps } from "tailwind-variants";

import { tv } from "./class-names.ts";
import { cx } from "./primitive.ts";

export const buttonStyles = tv({
	base: [
		"cms:[--btn-border:var(--cms-color-fg)]/15 cms:[--btn-icon-active:var(--btn-fg)] cms:[--btn-outline:var(--btn-bg)] cms:[--btn-radius:calc(var(--cms-radius-lg)-1px)] cms:[--btn-ring:var(--btn-bg)]/20",
		"cms:bg-(--btn-bg) cms:text-(--btn-fg) cms:ring-(--btn-ring) cms:outline-(--btn-outline) cms:hover:bg-(--btn-overlay)",
		"cms:relative cms:isolate cms:inline-flex cms:items-center cms:justify-center cms:border cms:border-(--btn-border) cms:font-medium cms:hover:no-underline",
		"cms:focus:outline-0 cms:focus-visible:ring-2 cms:focus-visible:ring-offset-3 cms:focus-visible:ring-offset-bg cms:focus-visible:outline cms:focus-visible:outline-offset-2",
		"cms:forced-colors:[--btn-icon:ButtonText] cms:forced-colors:hover:[--btn-icon:ButtonText] cms:*:[svg]:-mx-0.5 cms:*:[svg]:shrink-0 cms:*:[svg]:self-center cms:*:[svg]:text-(--btn-icon) cms:hover:*:[svg]:text-(--btn-icon-active)/90 cms:focus-visible:*:[svg]:text-(--btn-icon-active)/80",
		"cms:*:data-[slot=loader]:-mx-0.5 cms:*:data-[slot=loader]:shrink-0 cms:*:data-[slot=loader]:self-center cms:*:data-[slot=loader]:text-(--btn-icon)",
		"cms:disabled:opacity-50 cms:forced-colors:disabled:text-[GrayText] cms:pending:opacity-50",
		"cms:*:data-[slot=color-swatch]:-mx-0.5 cms:*:data-[slot=color-swatch]:shrink-0 cms:*:data-[slot=color-swatch]:self-center cms:*:data-[slot=color-swatch]:[--size:--spacing(5)]",
	],
	variants: {
		intent: {
			primary:
				"cms:[--btn-bg:var(--cms-color-primary)] cms:[--btn-fg:var(--cms-color-primary-fg)] cms:[--btn-icon-active:var(--primary-fg)]/80 cms:[--btn-icon:var(--primary-fg)]/60 cms:[--btn-overlay:color-mix(in_oklab,var(--cms-color-primary-fg)_10%,var(--cms-color-primary)_90%)]",
			secondary:
				"cms:[--btn-bg:var(--cms-color-secondary)] cms:[--btn-fg:var(--cms-color-secondary-fg)] cms:[--btn-icon:var(--cms-color-muted-fg)] cms:[--btn-outline:var(--cms-color-secondary-fg)] cms:[--btn-overlay:color-mix(in_oklab,var(--cms-color-secondary-fg)_10%,var(--cms-color-secondary)_90%)] cms:[--btn-ring:var(--cms-color-muted-fg)]/20",
			warning:
				"cms:[--btn-bg:var(--cms-color-warning)] cms:[--btn-fg:var(--cms-color-warning-fg)] cms:[--btn-icon:var(--cms-color-warning-fg)]/60 cms:[--btn-overlay:color-mix(in_oklab,var(--cms-color-white)_10%,var(--cms-color-warning)_90%)]",
			danger:
				"cms:[--btn-bg:var(--cms-color-danger)] cms:[--btn-fg:var(--cms-color-danger-fg)] cms:[--btn-icon:color-mix(in_oklab,var(--cms-color-danger-fg)_60%,var(--danger)_40%)] cms:[--btn-overlay:color-mix(in_oklab,var(--cms-color-white)_10%,var(--cms-color-danger)_90%)]",
			success:
				"cms:[--btn-bg:var(--cms-color-success)] cms:[--btn-fg:var(--cms-color-success-fg)] cms:[--btn-icon:color-mix(in_oklab,var(--cms-color-success-fg)_60%,var(--success)_40%)] cms:[--btn-overlay:color-mix(in_oklab,var(--cms-color-white)_10%,var(--cms-color-success)_90%)]",
			outline:
				"cms:border-border cms:[--btn-bg:transparent] cms:[--btn-icon:var(--cms-color-muted-fg)] cms:[--btn-outline:var(--cms-color-ring)] cms:[--btn-overlay:var(--cms-color-secondary)] cms:[--btn-ring:var(--cms-color-ring)]/20",
			plain:
				"cms:border-transparent cms:[--btn-bg:transparent] cms:[--btn-icon:var(--cms-color-muted-fg)] cms:[--btn-outline:var(--cms-color-ring)] cms:[--btn-overlay:var(--cms-color-secondary)] cms:[--btn-ring:var(--cms-color-ring)]/20",
		},
		size: {
			xs: [
				"cms:gap-x-1.5 cms:px-[calc(--spacing(3)-1px)] cms:py-[calc(--spacing(1.5)-1px)] cms:text-sm cms:min-block-8 cms:sm:px-2 cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-xs/4 cms:sm:min-block-7",
				"cms:*:[svg]:-mx-px cms:*:[svg]:block-3.5 cms:*:[svg]:inline-3.5 cms:sm:*:[svg]:block-3 cms:sm:*:[svg]:inline-3",
				"cms:*:data-[slot=loader]:-mx-px cms:*:data-[slot=loader]:block-3.5 cms:*:data-[slot=loader]:inline-3.5 cms:sm:*:data-[slot=loader]:block-3 cms:sm:*:data-[slot=loader]:inline-3",
			],
			sm: [
				"cms:gap-x-1.5 cms:px-3 cms:py-[calc(--spacing(2)-1px)] cms:min-block-9 cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/5 cms:sm:min-block-8",
				"cms:*:[svg]:block-4.5 cms:*:[svg]:inline-4.5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
				"cms:*:data-[slot=loader]:block-4.5 cms:*:data-[slot=loader]:inline-4.5 cms:sm:*:data-[slot=loader]:block-4 cms:sm:*:data-[slot=loader]:inline-4",
			],
			md: [
				"cms:gap-x-2 cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:min-block-10 cms:sm:px-3 cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/6 cms:sm:min-block-9",
				"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
				"cms:*:data-[slot=loader]:block-5 cms:*:data-[slot=loader]:inline-5 cms:sm:*:data-[slot=loader]:block-4 cms:sm:*:data-[slot=loader]:inline-4",
			],
			lg: [
				"cms:gap-x-2 cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(3)-1px)] cms:min-block-10 cms:sm:px-3 cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/7 cms:sm:min-block-9",
				"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4.5 cms:sm:*:[svg]:inline-4.5",
				"cms:*:data-[slot=loader]:block-5 cms:*:data-[slot=loader]:inline-5 cms:sm:*:data-[slot=loader]:block-4.5 cms:sm:*:data-[slot=loader]:inline-4.5",
			],
			"sq-xs": [
				"cms:touch-target cms:shrink-0 cms:block-8 cms:inline-8 cms:sm:block-7 cms:sm:inline-7",
				"cms:*:[svg]:block-3.5 cms:*:[svg]:inline-3.5 cms:sm:*:[svg]:block-3 cms:sm:*:[svg]:inline-3",
				"cms:*:data-[slot=loader]:block-3.5 cms:*:data-[slot=loader]:inline-3.5 cms:sm:*:data-[slot=loader]:block-3 cms:sm:*:data-[slot=loader]:inline-3",
			],
			"sq-sm": [
				"cms:touch-target cms:shrink-0 cms:block-10 cms:inline-10 cms:sm:block-8 cms:sm:inline-8",
				"cms:*:[svg]:block-4.5 cms:*:[svg]:inline-4.5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
				"cms:*:data-[slot=loader]:block-4.5 cms:*:data-[slot=loader]:inline-4.5 cms:sm:*:data-[slot=loader]:block-4 cms:sm:*:data-[slot=loader]:inline-4",
			],
			"sq-md": [
				"cms:touch-target cms:shrink-0 cms:block-11 cms:inline-11 cms:sm:block-9 cms:sm:inline-9",
				"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4.5 cms:sm:*:[svg]:inline-4.5",
				"cms:*:data-[slot=loader]:block-5 cms:*:data-[slot=loader]:inline-5 cms:sm:*:data-[slot=loader]:block-4.5 cms:sm:*:data-[slot=loader]:inline-4.5",
			],
			"sq-lg": [
				"cms:touch-target cms:shrink-0 cms:block-12 cms:inline-12 cms:sm:block-10 cms:sm:inline-10",
				"cms:*:[svg]:block-6 cms:*:[svg]:inline-6 cms:sm:*:[svg]:block-5 cms:sm:*:[svg]:inline-5",
				"cms:*:data-[slot=loader]:block-6 cms:*:data-[slot=loader]:inline-6 cms:sm:*:data-[slot=loader]:block-5 cms:sm:*:data-[slot=loader]:inline-5",
			],
		},

		isCircle: {
			true: "cms:rounded-full",
			false: "cms:rounded-lg",
		},
	},
	defaultVariants: {
		intent: "primary",
		size: "md",
		isCircle: false,
	},
});

export interface ButtonProps extends ButtonPrimitiveProps, VariantProps<typeof buttonStyles> {
	ref?: React.Ref<HTMLButtonElement>;
}

export function Button({
	className,
	intent,
	size,
	isCircle,
	ref,
	...props
}: ButtonProps): ReactNode {
	return (
		<ButtonPrimitive
			ref={ref}
			{...props}
			className={cx(
				buttonStyles({
					intent,
					size,
					isCircle,
				}),
				className,
			)}
		/>
	);
}
