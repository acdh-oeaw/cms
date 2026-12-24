import type { ReactNode } from "react";
import { useLocale } from "react-aria-components/I18nProvider";
import {
	SheetBackdrop,
	SheetContent as SheetContentPrimitive,
	type SheetContentProps as SheetContentPrimitiveProps,
	SheetOverlay,
	type SheetOverlayProps,
	Sheet as SheetPrimitive,
	SheetTrigger as SheetTriggerPrimitive,
} from "react-aria-components/Sheet";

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

const Sheet = SheetTriggerPrimitive;

interface SheetContentProps
	extends
		Omit<SheetOverlayProps, "children" | "position">,
		Pick<SheetContentPrimitiveProps, "children"> {
	isFloat?: boolean;
	position?: SheetOverlayProps["position"];
	overlay?: Omit<SheetOverlayProps, "children" | "position">;
	overscrollPadding?: boolean;
}

const positionVariants = {
	top: "cms:[--sheet-stack-y:8px] cms:w-full cms:max-w-[800px] cms:rounded-b-4xl cms:border-b cms:data-[float=false]:border-x cms:data-[float=true]:mx-2 cms:data-[float=true]:mt-2 cms:data-[float=true]:w-[calc(100%-1rem)] cms:data-[float=true]:border-b-0",
	bottom:
		"cms:[--sheet-stack-y:-8px] cms:w-full cms:max-w-[800px] cms:rounded-t-4xl cms:border-t cms:data-[float=false]:border-x cms:data-[float=true]:mx-2 cms:data-[float=true]:mb-2 cms:data-[float=true]:w-[calc(100%-1rem)] cms:data-[float=true]:border-t-0",
	left: "cms:[--sheet-stack-x:8px] cms:h-dvh cms:w-3/4 cms:border-r cms:sm:max-w-80 cms:data-[float=true]:my-2 cms:data-[float=true]:ml-2 cms:data-[float=true]:h-[calc(100dvh-1rem)] cms:data-[float=true]:border-r-0",
	right:
		"cms:[--sheet-stack-x:-8px] cms:h-dvh cms:w-3/4 cms:border-l cms:sm:max-w-80 cms:data-[float=true]:my-2 cms:data-[float=true]:mr-2 cms:data-[float=true]:h-[calc(100dvh-1rem)] cms:data-[float=true]:border-l-0",
	center:
		"cms:w-[calc(100%-2rem)] cms:max-w-lg cms:rounded-2xl cms:border cms:data-[float=true]:border-0",
};

const SheetContent = ({
	className,
	position = "bottom",
	isFloat = true,
	overlay,
	children,
	snapPoints,
	preventDismissal,
	...props
}: SheetContentProps): ReactNode => {
	const { direction } = useLocale();
	const resolvedPosition =
		position === "start"
			? direction === "rtl"
				? "right"
				: "left"
			: position === "end"
				? direction === "rtl"
					? "left"
					: "right"
				: position;
	return (
		<SheetOverlay
			{...props}
			{...overlay}
			snapPoints={snapPoints}
			position={position}
			preventDismissal={preventDismissal}
			className={cx("cms:z-50", overlay?.className)}
		>
			<SheetBackdrop
				swipeAnimation="sheet-backdrop"
				className="cms:data-[stack-index='0']:bg-black/15"
				swipeAnimationRange={snapPoints ? { start: snapPoints.length - 1 } : undefined}
			/>
			<SheetPrimitive
				overscrollPadding={isFloat ? false : (props.overscrollPadding ?? true)}
				stackAnimation="sheet-scale-back"
				data-float={isFloat}
				className={cx(
					"cms:relative cms:box-content cms:shrink-0 cms:origin-top cms:border-fg/20 cms:bg-overlay cms:text-overlay-fg cms:shadow-lg cms:transition-transform cms:[--sheet-gap:0px] cms:motion-reduce:transition-none cms:dark:border-border cms:data-[float=true]:[--sheet-gap:16px]",
					"cms:not-supports-[animation-timeline:view()]:data-has-descendants:transform-[translate(var(--sheet-stack-x,0px),var(--sheet-stack-y,0px))_scale(0.95)]",
					"cms:dark:data-[float=true]:ring-border cms:data-[float=true]:rounded-lg cms:data-[float=true]:ring cms:data-[float=true]:ring-fg/5",
					positionVariants[resolvedPosition],
					className,
				)}
			>
				{preventDismissal !== true && position === "bottom" && (
					<div
						aria-hidden="true"
						className="cms:pointer-events-none cms:absolute cms:inset-s-1/2 cms:inset-bs-2 cms:-translate-x-1/2 cms:rounded-full cms:bg-fg/30 cms:block-1 cms:inline-10"
					/>
				)}
				<SheetContentPrimitive
					data-slot="dialog"
					className="cms:peer/dialog cms:group/dialog cms:relative cms:flex cms:flex-col cms:overflow-hidden cms:outline-hidden cms:[--gutter:--spacing(6)] cms:max-block-[calc(var(--visual-viewport-height)-var(--sheet-gap))]"
				>
					{children}
				</SheetContentPrimitive>
			</SheetPrimitive>
		</SheetOverlay>
	);
};

const SheetTrigger = DialogTrigger;
const SheetFooter = DialogFooter;
const SheetHeader = DialogHeader;
const SheetTitle = DialogTitle;
const SheetDescription = DialogDescription;
const SheetBody = DialogBody;
const SheetClose = DialogClose;

export type { SheetContentProps };
export {
	Sheet,
	SheetBody,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
};
