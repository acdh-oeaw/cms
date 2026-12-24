import type { ReactNode } from "react";

import { tv } from "./class-names.ts";

export const badgeStyles = tv({
	base: [
		"cms:inline-flex cms:items-center cms:gap-x-1.5 cms:py-px cms:text-xs/5 cms:font-medium cms:forced-colors:outline",
		"cms:border cms:border-(--badge-border,transparent) cms:bg-(--badge-bg) cms:text-(--badge-fg)",
		"cms:group-hover:bg-(--badge-overlay) cms:group-focus:bg-(--badge-overlay)",
		"cms:*:data-[slot=icon]:shrink-0 cms:*:data-[slot=icon]:block-3 cms:*:data-[slot=icon]:inline-3",
		"cms:duration-200",
	],
	variants: {
		intent: {
			primary:
				"cms:[--badge-bg:var(--cms-color-primary-subtle)] cms:[--badge-fg:var(--cms-color-primary-subtle-fg)] cms:[--badge-overlay:var(--cms-color-primary)]/20",
			secondary:
				"cms:[--badge-bg:var(--cms-color-secondary)] cms:[--badge-fg:var(--cms-color-secondary-fg)] cms:[--badge-overlay:var(--cms-color-muted-fg)]/25",
			success:
				"cms:[--badge-bg:var(--cms-color-success-subtle)] cms:[--badge-fg:var(--cms-color-success-subtle-fg)] cms:[--badge-overlay:var(--cms-color-success)]/20",
			info: "cms:[--badge-bg:var(--cms-color-info-subtle)] cms:[--badge-fg:var(--cms-color-info-subtle-fg)] cms:[--badge-overlay:var(--cms-color-info)]/20",
			warning:
				"cms:[--badge-bg:var(--cms-color-warning-subtle)] cms:[--badge-fg:var(--cms-color-warning-subtle-fg)] cms:[--badge-overlay:var(--cms-color-warning)]/20",
			danger:
				"cms:[--badge-bg:var(--cms-color-danger-subtle)] cms:[--badge-fg:var(--cms-color-danger-subtle-fg)] cms:[--badge-overlay:var(--cms-color-danger)]/20",
			outline:
				"cms:[--badge-border:var(--cms-color-border)] cms:[--badge-overlay:var(--cms-color-secondary)]/20",
		},
		isCircle: {
			true: "cms:rounded-full cms:px-[calc(--spacing(2)-1px)]",
			false: "cms:rounded-sm cms:px-[calc(--spacing(1.5)-1px)]",
		},
	},
	defaultVariants: {
		intent: "primary",
		isCircle: true,
	},
});

export interface BadgeProps extends React.ComponentProps<"span"> {
	intent?: "primary" | "secondary" | "success" | "info" | "warning" | "danger" | "outline";
	isCircle?: boolean;
}

export function Badge({ intent, isCircle, className, ...props }: BadgeProps): ReactNode {
	return <span {...props} className={badgeStyles({ intent, isCircle, className })} />;
}
