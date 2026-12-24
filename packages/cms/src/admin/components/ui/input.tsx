import type { ReactNode } from "react";
import { Group, type GroupProps } from "react-aria-components/Group";
import {
	Input as InputPrimitive,
	type InputProps as InputPrimitiveProps,
} from "react-aria-components/Input";

import { cx } from "./primitive.ts";

interface InputProps extends InputPrimitiveProps {
	ref?: React.RefObject<HTMLInputElement | null>;
}
export function Input({ className, ref, ...props }: InputProps): ReactNode {
	return (
		<span data-slot="control" className="cms:relative cms:block cms:inline-full">
			<InputPrimitive
				className={cx(
					"cms:relative cms:block cms:appearance-none cms:rounded-lg cms:bg-(--control-bg,transparent) cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:inline-full cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)]",
					"cms:text-base/6 cms:text-fg cms:placeholder:text-muted-fg cms:sm:text-sm/6",
					"cms:border cms:border-input cms:enabled:hover:border-muted-fg/30",
					"cms:outline-hidden cms:focus:border-ring/70 cms:focus:ring-3 cms:focus:ring-ring/20 cms:focus:enabled:hover:border-ring/80",
					"cms:invalid:border-danger-subtle-fg/70 cms:invalid:enabled:hover:border-danger-subtle-fg/80 cms:focus:invalid:border-danger-subtle-fg/70 cms:focus:invalid:ring-danger-subtle-fg/20 cms:focus:invalid:enabled:hover:border-danger-subtle-fg/80",
					"cms:[&::-ms-reveal]:hidden cms:[&::-webkit-search-cancel-button]:hidden",
					"cms:disabled:bg-muted cms:forced-colors:in-disabled:text-[GrayText]",
					"cms:in-disabled:bg-muted cms:forced-colors:in-disabled:text-[GrayText]",
					"cms:dark:scheme-dark",
					className,
				)}
				ref={ref}
				{...props}
			/>
		</span>
	);
}

export function InputGroup({ className, ...props }: GroupProps): ReactNode {
	return (
		<Group
			data-slot="control"
			className={cx(
				"cms:relative cms:isolate cms:block",
				// icon
				"cms:sm:has-[>[data-slot=icon]:first-child]:[&_input]:ps-8 cms:sm:has-[>[data-slot=icon]:last-child]:[&_input]:pe-8 cms:has-[>[data-slot=icon]:first-child]:[&_input]:ps-10 cms:has-[>[data-slot=icon]:last-child]:[&_input]:pe-10",
				"cms:*:data-[slot=icon]:pointer-events-none cms:*:data-[slot=icon]:absolute cms:*:data-[slot=icon]:inset-bs-3 cms:*:data-[slot=icon]:z-10 cms:*:data-[slot=icon]:block-5 cms:*:data-[slot=icon]:inline-5 cms:sm:*:data-[slot=icon]:inset-bs-2.5 cms:sm:*:data-[slot=icon]:block-4 cms:sm:*:data-[slot=icon]:inline-4",
				"cms:sm:[&>[data-slot=icon]:first-child]:inset-s-2.5 cms:sm:[&>[data-slot=icon]:last-child]:inset-e-2.5 cms:[&>[data-slot=icon]:first-child]:inset-s-3 cms:[&>[data-slot=icon]:last-child]:inset-e-3",

				// loader
				"cms:sm:has-[[data-slot=loader]:first-child]:[&_input]:ps-8 cms:sm:has-[[data-slot=loader]:last-child]:[&_input]:pe-8 cms:has-[[data-slot=loader]:first-child]:[&_input]:ps-10 cms:has-[[data-slot=loader]:last-child]:[&_input]:pe-10",
				"cms:*:data-[slot=loader]:pointer-events-none cms:*:data-[slot=loader]:absolute cms:*:data-[slot=loader]:inset-bs-3 cms:*:data-[slot=loader]:z-10 cms:*:data-[slot=loader]:block-5 cms:*:data-[slot=loader]:inline-5 cms:sm:*:data-[slot=loader]:inset-bs-2.5 cms:sm:*:data-[slot=loader]:block-4 cms:sm:*:data-[slot=loader]:inline-4",
				"cms:sm:[&>[data-slot=loader]:first-child]:inset-s-2.5 cms:sm:[&>[data-slot=loader]:last-child]:inset-e-2.5 cms:[&>[data-slot=loader]:first-child]:inset-s-3 cms:[&>[data-slot=loader]:last-child]:inset-e-3",

				// text
				"cms:sm:has-[[data-slot=text]:first-child]:[&_input]:ps-(--input-gutter-start,--spacing(10)) cms:sm:has-[[data-slot=text]:last-child]:[&_input]:pe-(--input-gutter-end,--spacing(10)) cms:has-[[data-slot=text]:first-child]:[&_input]:ps-[calc(var(--input-gutter-start)+(--spacing(2)))] cms:has-[[data-slot=text]:last-child]:[&_input]:pe-[calc(var(--input-gutter-end)+(--spacing(2)))]",
				"cms:*:data-[slot=text]:absolute cms:*:data-[slot=text]:inset-bs-0 cms:*:data-[slot=text]:z-10 cms:*:data-[slot=text]:grow cms:*:data-[slot=text]:content-center cms:*:data-[slot=text]:block-full cms:*:data-[slot=text]:max-inline-fit cms:[&>[data-slot='text']:not([class*='pointer-events'])]:pointer-events-none",
				"cms:sm:[&>[data-slot=text]:first-child:not([class*='start-'])]:inset-s-2.5 cms:sm:[&>[data-slot=text]:last-child:not([class*='end-'])]:inset-e-2.5 cms:[&>[data-slot=text]:first-child:not([class*='start-'])]:inset-s-3 cms:[&>[data-slot=text]:last-child:not([class*='end-'])]:inset-e-3",

				// keyboard
				"cms:sm:has-[[data-slot=keyboard]:first-child]:[&_input]:ps-(--input-gutter-start,--spacing(10)) cms:sm:has-[[data-slot=keyboard]:last-child]:[&_input]:pe-(--input-gutter-end,--spacing(10)) cms:has-[[data-slot=keyboard]:first-child]:[&_input]:ps-[calc(var(--input-gutter-start)+(--spacing(2)))] cms:has-[[data-slot=keyboard]:last-child]:[&_input]:pe-[calc(var(--input-gutter-end)+(--spacing(2)))]",
				"cms:*:data-[slot=keyboard]:absolute cms:*:data-[slot=keyboard]:inset-bs-0 cms:*:data-[slot=keyboard]:z-10 cms:*:data-[slot=keyboard]:grow cms:*:data-[slot=keyboard]:content-center cms:*:data-[slot=keyboard]:block-full cms:*:data-[slot=keyboard]:max-inline-fit cms:[&>[data-slot='keyboard']:not([class*='pointer-events'])]:pointer-events-none",
				"cms:sm:[&>[data-slot=keyboard]:first-child:not([class*='start-'])]:inset-s-2.5 cms:sm:[&>[data-slot=keyboard]:last-child:not([class*='end-'])]:inset-e-2.5 cms:[&>[data-slot=keyboard]:first-child:not([class*='start-'])]:inset-s-3 cms:[&>[data-slot=keyboard]:last-child:not([class*='end-'])]:inset-e-3",

				// button
				"cms:sm:has-[>button:first-child]:[&_input]:ps-(--input-gutter-start,--spacing(14)) cms:sm:has-[>button:last-child]:[&_input]:pe-(--input-gutter-end,--spacing(14)) cms:has-[>button:first-child]:[&_input]:ps-(--input-gutter-start,--spacing(16)) cms:has-[>button:last-child]:[&_input]:pe-(--input-gutter-end,--spacing(16))",
				"cms:[&>button:first-child]:rounded-e-none cms:[&>button:last-child]:rounded-s-none",
				"cms:*:[button]:absolute cms:*:[button]:inset-bs-0 cms:*:[button]:z-10 cms:*:[button]:min-block-11 cms:sm:*:[button]:min-block-9 cms:[&>button[data-intent=outline]]:border-input",
				"cms:[&>button:first-child]:inset-s-0 cms:[&>button:last-child]:inset-e-0",

				"cms:[&>[data-slot='icon']:not([class*='text-'])]:text-muted-fg cms:[&>[data-slot='loader']:not([class*='text-'])]:text-muted-fg cms:[&>[data-slot='text']:not([class*='text-'])]:text-muted-fg",
				className,
			)}
			{...props}
		/>
	);
}
