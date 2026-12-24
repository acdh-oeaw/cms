import type { ReactNode } from "react";
import {
	DialogTrigger as DialogTriggerPrimitive,
	type DialogTriggerProps,
} from "react-aria-components/Dialog";
import {
	OverlayArrow,
	Popover as PopoverPrimitive,
	type PopoverProps,
} from "react-aria-components/Popover";

import {
	DialogBody,
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "./dialog.tsx";
import { cx } from "./primitive.ts";

const Popover = (props: DialogTriggerProps): ReactNode => <DialogTriggerPrimitive {...props} />;

const PopoverTitle = DialogTitle;
const PopoverHeader = DialogHeader;
const PopoverBody = DialogBody;
const PopoverFooter = DialogFooter;

interface PopoverContentProps extends PopoverProps {
	arrow?: boolean;
	ref?: React.Ref<HTMLDivElement>;
}

const PopoverContent = ({
	children,
	arrow = false,
	className,
	ref,
	...props
}: PopoverContentProps): ReactNode => {
	const offset = props.offset ?? (arrow ? 12 : 8);
	return (
		<PopoverPrimitive
			ref={ref}
			offset={offset}
			className={cx(
				"cms:[--visual-viewport-vertical-padding:16px] cms:sm:[--visual-viewport-vertical-padding:32px]",
				"cms:max-block-[calc(var(--visual-viewport-height)-var(--visual-viewport-vertical-padding)*2)]",
				"cms:group/popover cms:origin-(--trigger-anchor-point) cms:rounded-(--popover-radius) cms:bg-overlay cms:text-overlay-fg cms:shadow-xs cms:ring cms:ring-muted-fg/20 cms:outline-hidden cms:drop-shadow-xl cms:transition-transform cms:[--gutter:--spacing(6)] cms:[--popover-radius:var(--cms-radius-lg)] cms:max-inline-xs cms:min-inline-(--trigger-width) cms:sm:text-sm cms:dark:ring-border cms:dark:backdrop-saturate-200 cms:**:[[role=dialog]]:[--gutter:--spacing(6)]",
				"cms:entering:animate-in cms:entering:fade-in cms:exiting:animate-out cms:exiting:fade-out",
				"cms:placement-left:entering:slide-in-from-right-1 cms:placement-right:entering:slide-in-from-left-1 cms:placement-top:entering:slide-in-from-bottom-1 cms:placement-bottom:entering:slide-in-from-top-1",
				"cms:placement-left:exiting:slide-out-to-right-1 cms:placement-right:exiting:slide-out-to-left-1 cms:placement-top:exiting:slide-out-to-bottom-1 cms:placement-bottom:exiting:slide-out-to-top-1",
				"cms:forced-colors:bg-[Canvas]",
				className,
			)}
			{...props}
		>
			{(values) => (
				<>
					{arrow && (
						<OverlayArrow className="cms:group">
							<svg
								width={12}
								height={12}
								viewBox="0 0 12 12"
								className="cms:block cms:fill-overlay cms:stroke-border cms:group-placement-left:-rotate-90 cms:group-placement-right:rotate-90 cms:group-placement-bottom:rotate-180 cms:forced-colors:fill-[Canvas] cms:forced-colors:stroke-[ButtonBorder]"
							>
								<path d="M0 0 L6 6 L12 0" />
							</svg>
						</OverlayArrow>
					)}
					<div
						data-slot="popover-inner"
						className="cms:flex cms:flex-col cms:overflow-y-auto cms:max-block-[inherit]"
					>
						{typeof children === "function" ? children(values) : children}
					</div>
				</>
			)}
		</PopoverPrimitive>
	);
};

const PopoverTrigger = DialogTrigger;
const PopoverClose = DialogClose;
const PopoverDescription = DialogDescription;

export type { PopoverContentProps, PopoverProps };
export {
	Popover,
	PopoverBody,
	PopoverClose,
	PopoverContent,
	PopoverDescription,
	PopoverFooter,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
};
