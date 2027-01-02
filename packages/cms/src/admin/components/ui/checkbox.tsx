import { CheckIcon, MinusIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
	CheckboxButton,
	type CheckboxButtonProps,
	CheckboxField as CheckboxFieldPrimitive,
	type CheckboxFieldProps,
} from "react-aria-components/Checkbox";
import {
	CheckboxGroup as CheckboxGroupPrimitive,
	type CheckboxGroupProps,
} from "react-aria-components/CheckboxGroup";
import { composeRenderProps } from "react-aria-components/composeRenderProps";

import { twMerge } from "./class-names.ts";
import { Label } from "./field.tsx";
import { cx } from "./primitive.ts";

export function CheckboxGroup({ className, ...props }: CheckboxGroupProps): ReactNode {
	return (
		<CheckboxGroupPrimitive
			{...props}
			data-slot="control"
			className={cx(
				"cms:space-y-3 cms:*:data-[slot=label]:block cms:**:[[slot=description]]:block cms:has-[[slot=description]]:**:data-[slot=label]:font-medium cms:has-[[slot=description]]:not-has-[[slot=errorMessage]]:space-y-6",
				className,
			)}
		/>
	);
}

export function CheckboxField({ className, ...props }: CheckboxFieldProps): ReactNode {
	return (
		<CheckboxFieldPrimitive
			data-slot="control"
			{...props}
			className={cx(
				"cms:grid cms:grid-cols-[1.125rem_1fr] cms:gap-x-3 cms:gap-y-1 cms:sm:grid-cols-[1rem_1fr]",
				"cms:*:data-[slot=control]:col-start-1 cms:*:data-[slot=control]:row-start-1 cms:*:data-[slot=control]:mbs-0.75 cms:sm:*:data-[slot=control]:mbs-1",
				"cms:*:[[slot=errorMessage]]:col-span-full",
				"cms:**:data-[slot=control-label]:col-start-2 cms:**:data-[slot=control-label]:row-start-1",
				"cms:*:[[slot=description]]:col-start-2 cms:*:[[slot=description]]:row-start-2",
				"cms:has-[[slot=description]]:**:data-[slot=control-label]:font-medium",
				className,
			)}
		/>
	);
}

export function Checkbox({ className, ...props }: CheckboxButtonProps): ReactNode {
	return (
		<CheckboxButton
			className={cx(
				"cms:group cms:col-span-full cms:inline-flex cms:gap-x-3 cms:focus:outline-hidden",
				className,
			)}
			{...props}
		>
			{composeRenderProps(
				props.children,
				(children, { isSelected, isIndeterminate, isInvalid }) => {
					const indicator = isIndeterminate ? (
						<MinusIcon data-slot="check-indicator" />
					) : isSelected ? (
						<CheckIcon data-slot="check-indicator" />
					) : null;

					return (
						<div
							className={twMerge(
								"cms:grid cms:grid-cols-[1.125rem_1fr] cms:items-center cms:gap-y-1 cms:sm:grid-cols-[1rem_1fr] cms:has-data-[slot=control-label]:gap-x-3",
							)}
						>
							<span
								data-slot="indicator"
								className={twMerge([
									"cms:relative cms:isolate cms:col-start-1 cms:row-start-1 cms:flex cms:shrink-0 cms:items-center cms:justify-center cms:rounded-sm cms:bg-(--control-bg,transparent) cms:text-bg cms:inset-ring cms:inset-ring-input cms:transition cms:group-hover:inset-ring-muted-fg/30 cms:group-focus-visible:inset-ring-ring",
									"cms:block-4.5 cms:inline-4.5 cms:*:data-[slot=check-indicator]:block-4 cms:*:data-[slot=check-indicator]:inline-4 cms:sm:block-4 cms:sm:inline-4 cms:sm:*:data-[slot=check-indicator]:block-3.5 cms:sm:*:data-[slot=check-indicator]:inline-3.5",
									"cms:in-disabled:bg-muted",
									(isSelected || isIndeterminate) && [
										"cms:bg-(--checkbox-bg,var(--cms-color-primary)) cms:text-(--checkbox-fg,var(--cms-color-primary-fg)) cms:inset-ring-(--checkbox-ring,var(--cms-color-ring))",
										"cms:group-invalid:bg-danger cms:group-invalid:text-danger-fg cms:group-invalid:inset-ring-danger-subtle-fg/70 cms:dark:group-invalid:inset-ring-danger-subtle-fg/70",
									],
									isInvalid &&
										"cms:bg-danger-subtle/5 cms:text-danger-fg cms:ring-danger-subtle-fg/20 cms:inset-ring-danger-subtle-fg/70 cms:group-hover:inset-ring-danger-subtle-fg/70",
								])}
							>
								{indicator}
							</span>
							<Label
								className="cms:col-start-2 cms:row-start-1"
								data-slot="control-label"
								elementType="span"
							>
								{children}
							</Label>
						</div>
					);
				},
			)}
		</CheckboxButton>
	);
}
