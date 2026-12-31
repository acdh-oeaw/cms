import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
	CalendarCell,
	CalendarGrid,
	CalendarGridBody,
	CalendarGridHeader as CalendarGridHeaderPrimitive,
	CalendarHeaderCell,
	CalendarMonthPicker,
	Calendar as CalendarPrimitive,
	type CalendarProps as CalendarPrimitiveProps,
	CalendarYearPicker,
	type DateValue,
} from "react-aria-components/Calendar";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import { Heading } from "react-aria-components/Heading";
import { useLocale } from "react-aria-components/I18nProvider";

import { twMerge } from "./class-names.ts";
import { Button } from "./button.tsx";
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger } from "./select.tsx";

const CalendarHeader = ({ className, ...props }: React.ComponentProps<"header">): ReactNode => {
	const { direction } = useLocale();
	return (
		<header
			data-slot="calendar-header"
			/** The touch target of the last button is 8px wider than the button, and would make the popover scroll. */
			className={twMerge(
				"cms:flex cms:justify-between cms:gap-1.5 cms:ps-1.5 cms:pe-2 cms:pbs-1 cms:pbe-5 cms:inline-full cms:sm:pbe-4",
				className,
			)}
			{...props}
		>
			<div className="cms:flex cms:items-center cms:gap-1.5">
				<CalendarMonthPicker>
					{({ items, ...props }) => (
						<Select {...props}>
							<SelectTrigger />
							<SelectContent items={items}>
								{(item) => (
									<SelectItem textValue={item.formatted}>
										<SelectLabel>{item.formatted}</SelectLabel>
									</SelectItem>
								)}
							</SelectContent>
						</Select>
					)}
				</CalendarMonthPicker>
				<CalendarYearPicker>
					{({ items, ...props }) => (
						<Select {...props}>
							<SelectTrigger />
							<SelectContent items={items}>
								{(item) => (
									<SelectItem textValue={item.formatted}>
										<SelectLabel>{item.formatted}</SelectLabel>
									</SelectItem>
								)}
							</SelectContent>
						</Select>
					)}
				</CalendarYearPicker>
			</div>
			<Heading className="cms:sr-only" />
			<div className="cms:flex cms:items-center cms:gap-1">
				<Button
					size="sq-sm"
					className="cms:block-8 cms:inline-8 cms:sm:block-7 cms:sm:inline-7 cms:**:[svg]:text-fg"
					isCircle
					intent="plain"
					slot="previous"
				>
					{direction === "rtl" ? <ChevronRightIcon /> : <ChevronLeftIcon />}
				</Button>
				<Button
					size="sq-sm"
					className="cms:block-8 cms:inline-8 cms:sm:block-7 cms:sm:inline-7 cms:**:[svg]:text-fg"
					isCircle
					intent="plain"
					slot="next"
				>
					{direction === "rtl" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
				</Button>
			</div>
		</header>
	);
};

const CalendarGridHeader = (): ReactNode => (
	<CalendarGridHeaderPrimitive>
		{(day) => (
			<CalendarHeaderCell className="cms:pbe-2 cms:text-center cms:text-sm/6 cms:font-semibold cms:text-muted-fg cms:sm:px-0 cms:sm:py-0.5 cms:lg:text-xs">
				{day}
			</CalendarHeaderCell>
		)}
	</CalendarGridHeaderPrimitive>
);

interface CalendarProps<T extends DateValue> extends CalendarPrimitiveProps<T> {
	className?: string;
}

const Calendar = <T extends DateValue>({ className, ...props }: CalendarProps<T>): ReactNode => (
	<CalendarPrimitive data-slot="calendar" {...props}>
		<CalendarHeader />
		<CalendarGrid>
			<CalendarGridHeader />
			<CalendarGridBody>
				{(date) => (
					<CalendarCell
						date={date}
						className={composeRenderProps(
							className,
							(className, { isSelected, isToday, isDisabled }) =>
								twMerge(
									"cms:relative cms:flex cms:cursor-default cms:items-center cms:justify-center cms:rounded-lg cms:text-fg cms:tabular-nums cms:outline-hidden cms:block-11 cms:inline-11 cms:hover:bg-secondary-fg/15 cms:sm:text-sm/6 cms:sm:block-9 cms:sm:inline-9 cms:forced-colors:text-[ButtonText] cms:forced-colors:outline-0",
									isSelected &&
										"cms:bg-primary cms:text-primary-fg cms:hover:bg-primary/90 cms:data-invalid:bg-danger cms:data-invalid:text-danger-fg cms:forced-colors:bg-[Highlight] cms:forced-colors:text-[Highlight] cms:forced-colors:data-invalid:bg-[Mark] cms:pressed:bg-primary",
									isDisabled && "cms:text-muted-fg cms:forced-colors:text-[GrayText]",
									isToday &&
										"cms:after:pointer-events-none cms:after:absolute cms:after:inset-s-1/2 cms:after:inset-be-1 cms:after:z-10 cms:after:-translate-x-1/2 cms:after:rounded-full cms:after:bg-primary cms:after:block-0.75 cms:after:inline-0.75 cms:focus-visible:after:bg-primary-fg cms:selected:after:bg-primary-fg",
									className,
								),
						)}
					/>
				)}
			</CalendarGridBody>
		</CalendarGrid>
	</CalendarPrimitive>
);

export type { CalendarProps };
export { Calendar, CalendarGridHeader, CalendarHeader };
