import type { DateDuration } from "@internationalized/date";
import { CalendarDaysIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import type { DateValue } from "react-aria-components/DateField";
import {
	DatePicker as DatePickerPrimitive,
	type DatePickerProps as DatePickerPrimitiveProps,
} from "react-aria-components/DatePicker";
import type { GroupProps } from "react-aria-components/Group";
import type { PopoverProps } from "react-aria-components/Popover";
import { twJoin } from "tailwind-merge";

import { Calendar } from "./calendar.tsx";
import { DateInput } from "./date-field.tsx";
import { fieldStyles } from "./field.tsx";
import { InputGroup } from "./input.tsx";
import { ModalContent } from "./modal.tsx";
import { PopoverContent } from "./popover.tsx";
import { cx } from "./primitive.ts";
import { RangeCalendar } from "./range-calendar.tsx";
import { useIsMobile } from "./use-mobile.ts";

export interface DatePickerProps<T extends DateValue> extends DatePickerPrimitiveProps<T> {
	popover?: Omit<PopoverProps, "children">;
}

export function DatePicker<T extends DateValue>({
	className,
	children,
	popover,
	...props
}: DatePickerProps<T>): ReactNode {
	return (
		<DatePickerPrimitive
			data-slot="control"
			className={cx(fieldStyles({ className: "cms:group" }), className)}
			{...props}
		>
			{(values) => (
				<>
					{typeof children === "function" ? children(values) : children}
					<DatePickerOverlay {...popover} />
				</>
			)}
		</DatePickerPrimitive>
	);
}

export interface DatePickerOverlayProps extends Omit<PopoverProps, "children"> {
	range?: boolean;
	visibleDuration?: DateDuration;
	pageBehavior?: "visible" | "single";
}

export function DatePickerOverlay({
	visibleDuration = { months: 1 },
	pageBehavior = "visible",
	placement = "bottom",
	range,
	...props
}: DatePickerOverlayProps): ReactNode {
	const isMobile = useIsMobile();

	return isMobile ? (
		<ModalContent closeButton={false}>
			<div className="cms:flex cms:justify-center cms:p-6">
				{range === true ? (
					<RangeCalendar pageBehavior={pageBehavior} visibleDuration={visibleDuration} />
				) : (
					<Calendar />
				)}
			</div>
		</ModalContent>
	) : (
		<PopoverContent
			placement={placement}
			arrow={false}
			className={twJoin(
				"cms:flex cms:snap-x cms:justify-center cms:p-4 cms:max-inline-none cms:min-inline-auto cms:sm:p-2 cms:sm:pbs-3 cms:sm:min-inline-66",
				visibleDuration.months === 1 ? "cms:sm:max-inline-2xs" : "cms:sm:max-inline-none",
			)}
			{...props}
		>
			{range === true ? (
				<RangeCalendar pageBehavior={pageBehavior} visibleDuration={visibleDuration} />
			) : (
				<Calendar />
			)}
		</PopoverContent>
	);
}

export function DatePickerTrigger({ className, ...props }: GroupProps): ReactNode {
	return (
		<InputGroup className={cx("cms:*:data-[slot=control]:inline-full", className)} {...props}>
			<DateInput />
			<Button
				data-slot="date-picker-trigger"
				className={twJoin(
					"cms:touch-target cms:grid cms:place-content-center cms:outline-hidden",
					"cms:text-muted-fg cms:hover:text-fg cms:focus-visible:text-fg cms:pressed:text-fg",
					"cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)]",
					"cms:*:block-5 cms:*:inline-5 cms:sm:*:block-4 cms:sm:*:inline-4",
				)}
			>
				<CalendarDaysIcon />
			</Button>
		</InputGroup>
	);
}
