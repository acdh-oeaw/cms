import type { ReactNode } from "react";
import {
	DateField as DateFieldPrimitive,
	type DateFieldProps,
	DateInput as DateInputPrimitive,
	type DateInputProps,
	DateSegment,
	type DateValue,
} from "react-aria-components/DateField";
import { twJoin } from "tailwind-merge";

import { fieldStyles } from "./field.tsx";
import { cx } from "./primitive.ts";

export function DateField<T extends DateValue>({
	className,
	...props
}: DateFieldProps<T>): ReactNode {
	return (
		<DateFieldPrimitive
			{...props}
			data-slot="control"
			className={cx(fieldStyles({ className: "cms:w-fit" }), className)}
		/>
	);
}

export function DateInput({ className, ...props }: Omit<DateInputProps, "children">): ReactNode {
	return (
		<span data-slot="control" className="cms:relative cms:block">
			<DateInputPrimitive
				className={cx(
					"cms:relative cms:block cms:appearance-none cms:rounded-lg cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)]",
					"cms:text-base/6 cms:text-fg cms:placeholder:text-muted-fg cms:sm:text-sm/6",
					"cms:bg-(--control-bg,transparent)",
					"cms:border cms:border-input cms:enabled:hover:border-muted-fg/30",
					"cms:focus-within:border-ring/70 cms:focus-within:bg-primary-subtle/5 cms:focus-within:ring-3 cms:focus-within:ring-ring/20 cms:focus-within:outline-hidden cms:focus-within:hover:border-ring/80",
					"cms:group-open:border-ring/70 cms:group-open:bg-primary-subtle/5 cms:group-open:ring-3 cms:group-open:ring-ring/20 cms:group-open:outline-hidden cms:group-open:enabled:hover:border-ring/80",
					"cms:invalid:border-danger-subtle-fg/70 cms:invalid:bg-danger-subtle/5 cms:invalid:enabled:hover:border-danger-subtle-fg/80 cms:focus-within:invalid:border-danger-subtle-fg/70 cms:focus-within:invalid:bg-danger-subtle/5 cms:focus-within:invalid:ring-danger-subtle-fg/20 cms:focus-within:invalid:hover:border-danger-subtle-fg/80",
					"cms:disabled:bg-muted cms:in-disabled:bg-muted cms:forced-colors:disabled:text-[GrayText] cms:forced-colors:in-disabled:text-[GrayText]",
					"cms:dark:scheme-dark",
					className,
				)}
				{...props}
			>
				{(segment) => (
					<DateSegment
						segment={segment}
						className={twJoin(
							"cms:inline cms:shrink-0 cms:rounded-sm cms:px-1 cms:py-0.5 cms:tracking-wider cms:text-fg cms:caret-transparent cms:outline-0 cms:data-placeholder:not-data-focused:text-muted-fg cms:sm:text-sm cms:type-literal:px-0",
							"cms:focus:bg-primary-subtle cms:focus:text-primary-subtle-fg cms:focus:data-invalid:bg-danger-subtle cms:focus:data-invalid:text-danger-subtle-fg cms:forced-colors:focus:bg-[Highlight] cms:forced-colors:focus:text-[HighlightText]",
							"cms:forced-color-adjust-none cms:forced-colors:text-[ButtonText]",
							"cms:disabled:bg-muted cms:in-disabled:bg-muted cms:forced-colors:disabled:text-[GrayText]",
						)}
					/>
				)}
			</DateInputPrimitive>
		</span>
	);
}
