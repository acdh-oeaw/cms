import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import {
	OverlayArrow,
	Tooltip as TooltipPrimitive,
	type TooltipProps as TooltipPrimitiveProps,
	TooltipTrigger as TooltipTriggerPrimitive,
} from "react-aria-components/Tooltip";
import { twJoin } from "tailwind-merge";
import type { VariantProps } from "tailwind-variants";

import { tv } from "./class-names.ts";

const tooltipStyles = tv({
	base: [
		"cms:group cms:origin-(--trigger-anchor-point) cms:rounded-lg cms:border cms:border-(--tooltip-border) cms:px-2.5 cms:py-1.5 cms:text-sm/6 cms:will-change-transform cms:[--tooltip-border:var(--cms-color-muted-fg)]/30 cms:max-inline-sm cms:dark:shadow-none cms:*:[strong]:font-medium",
	],
	variants: {
		inverse: {
			true: [
				"cms:border-transparent cms:bg-fg cms:text-bg",
				"cms:**:[[class~='cms:text-muted-fg']]:text-bg/60",
			],
			false: "cms:bg-overlay cms:text-overlay-fg",
		},
		isEntering: {
			true: [
				"cms:animate-in cms:fade-in",
				"cms:placement-left:slide-in-from-right-1 cms:placement-right:slide-in-from-left-1 cms:placement-top:slide-in-from-bottom-1 cms:placement-bottom:slide-in-from-top-1",
			],
		},
		isExiting: {
			true: [
				"cms:animate-in cms:direction-reverse cms:fade-in",
				"cms:placement-left:slide-out-to-right-1 cms:placement-right:slide-out-to-left-1 cms:placement-top:slide-out-to-bottom-1 cms:placement-bottom:slide-out-to-top-1",
			],
		},
	},
	defaultVariants: {
		inverse: false,
	},
});

type TooltipProps = React.ComponentProps<typeof TooltipTriggerPrimitive>;
const Tooltip = (props: TooltipProps): ReactNode => <TooltipTriggerPrimitive {...props} />;

interface TooltipContentProps
	extends Omit<TooltipPrimitiveProps, "children">, VariantProps<typeof tooltipStyles> {
	arrow?: boolean;
	children?: React.ReactNode;
}

const TooltipContent = ({
	offset = 10,
	arrow = true,
	inverse,
	children,
	...props
}: TooltipContentProps): ReactNode => (
	<TooltipPrimitive
		{...props}
		offset={offset}
		className={composeRenderProps(props.className, (className, renderProps) =>
			tooltipStyles({
				...renderProps,
				inverse,
				className,
			}),
		)}
	>
		{arrow && (
			<OverlayArrow className="cms:group">
				<svg
					width={12}
					height={12}
					viewBox="0 0 12 12"
					className={twJoin(
						"cms:block cms:group-placement-left:-rotate-90 cms:group-placement-right:rotate-90 cms:group-placement-bottom:rotate-180 cms:forced-colors:fill-[Canvas] cms:forced-colors:stroke-[ButtonBorder]",
						inverse === true
							? "cms:fill-fg cms:stroke-transparent"
							: "cms:fill-overlay cms:stroke-(--tooltip-border)",
					)}
				>
					<path d="M0 0 L6 6 L12 0" />
				</svg>
			</OverlayArrow>
		)}
		{children}
	</TooltipPrimitive>
);

const TooltipTrigger = Button;

export type { TooltipContentProps, TooltipProps };
export { Tooltip, TooltipContent, TooltipTrigger };
