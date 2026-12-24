import type { ReactNode } from "react";
import { CalendarCell, CalendarGrid, CalendarGridBody } from "react-aria-components/Calendar";
import type { DateValue } from "react-aria-components/DateField";
import {
	RangeCalendar as RangeCalendarPrimitive,
	type RangeCalendarProps,
} from "react-aria-components/RangeCalendar";
import { twJoin } from "tailwind-merge";

import { twMerge } from "./class-names.ts";
import { CalendarGridHeader, CalendarHeader } from "./calendar.tsx";

export function RangeCalendar<T extends DateValue>({
	visibleDuration = { months: 1 },
	...props
}: RangeCalendarProps<T>): ReactNode {
	return (
		<RangeCalendarPrimitive data-slot="calendar" visibleDuration={visibleDuration} {...props}>
			<CalendarHeader />
			<div className="cms:flex cms:snap-x cms:items-start cms:justify-stretch cms:gap-6 cms:overflow-auto cms:sm:gap-10">
				{Array.from({ length: visibleDuration.months ?? 1 }).map((_, index) => {
					const id = index + 1;
					return (
						<CalendarGrid
							key={index}
							offset={id >= 2 ? { months: id - 1 } : undefined}
							className="cms:[&_td]:border-collapse cms:[&_td]:px-0 cms:[&_td]:py-0.5"
						>
							<CalendarGridHeader />
							<CalendarGridBody className="cms:snap-start">
								{(date) => (
									<CalendarCell
										date={date}
										className={({ isToday }) =>
											twJoin(
												"cms:shrink-0 cms:[--cell-fg:var(--cms-color-primary-subtle-fg)] cms:[--cell:var(--cms-color-primary-subtle)]",
												"cms:group/calendar-cell cms:relative cms:cursor-default cms:leading-[2.286rem] cms:outline-hidden cms:block-11 cms:inline-11 cms:sm:text-sm cms:sm:block-9 cms:sm:inline-9 cms:outside-month:text-muted-fg cms:selection-start:rounded-s-lg cms:selection-end:rounded-e-lg",
												"cms:selected:bg-(--cell) cms:selected:text-(--cell-fg)",
												"cms:focus-visible:after:bg-primary-fg cms:selected:after:bg-primary-fg",
												"cms:invalid:selected:bg-danger-subtle",
												"cms:[td:first-child_&]:rounded-s-lg cms:[td:last-child_&]:rounded-e-lg",
												"cms:forced-colors:selected:bg-[Highlight] cms:forced-colors:selected:text-[HighlightText] cms:forced-colors:invalid:selected:bg-[Mark]",
												isToday &&
													"cms:after:pointer-events-none cms:after:absolute cms:after:inset-s-1/2 cms:after:inset-be-1 cms:after:z-10 cms:after:-translate-x-1/2 cms:after:rounded-full cms:after:bg-primary cms:after:block-0.75 cms:after:inline-0.75 cms:selected:after:bg-primary-fg",
											)
										}
									>
										{({
											formattedDate,
											isSelected,
											isSelectionStart,
											isSelectionEnd,
											isDisabled,
										}) => (
											<span
												className={twMerge(
													"cms:flex cms:items-center cms:justify-center cms:rounded-lg cms:tabular-nums cms:forced-color-adjust-none cms:block-full cms:inline-full",
													isSelected && (isSelectionStart || isSelectionEnd)
														? "cms:bg-primary cms:text-primary-fg cms:group-invalid/calendar-cell:bg-danger cms:group-invalid/calendar-cell:text-danger-fg cms:forced-colors:bg-[Highlight] cms:forced-colors:text-[HighlightText] cms:forced-colors:group-invalid/calendar-cell:bg-[Mark]"
														: isSelected
															? [
																	// hover
																	"cms:group-hover/calendar-cell:bg-primary/15",
																	// pressed
																	"cms:group-pressed/calendar-cell:bg-(--cell)",
																	// invalid
																	"cms:group-invalid/calendar-cell:text-danger-subtle-fg cms:group-invalid/calendar-cell:group-hover/calendar-cell:bg-danger/15 cms:group-invalid/calendar-cell:group-pressed/calendar-cell:bg-danger/30",
																	// forced-colors
																	"cms:forced-colors:text-[HighlightText] cms:forced-colors:group-hover/calendar-cell:bg-[Highlight] cms:forced-colors:group-invalid:group-hover/calendar-cell:bg-[Mark] cms:forced-colors:group-pressed/calendar-cell:bg-[Highlight] cms:forced-colors:group-invalid/calendar-cell:group-pressed/calendar-cell:bg-[Mark]",
																]
															: "cms:group-hover/calendar-cell:bg-secondary-fg/15 cms:group-pressed/calendar-cell:bg-secondary-fg/20 cms:forced-colors:group-pressed/calendar-cell:bg-[Highlight]",
													isDisabled && "cms:opacity-50 cms:forced-colors:text-[GrayText]",
												)}
											>
												{formattedDate}
											</span>
										)}
									</CalendarCell>
								)}
							</CalendarGridBody>
						</CalendarGrid>
					);
				})}
			</div>
		</RangeCalendarPrimitive>
	);
}
