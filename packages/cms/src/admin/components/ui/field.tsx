import type { ReactNode } from "react";
import {
	FieldError as FieldErrorPrimitive,
	type FieldErrorProps,
} from "react-aria-components/FieldError";
import {
	LabelContext,
	Label as LabelPrimitive,
	type LabelProps,
} from "react-aria-components/Label";
import { Text, type TextProps } from "react-aria-components/Text";

import { tv, twMerge } from "./class-names.ts";
import { cx } from "./primitive.ts";

export const labelStyles = tv({
	base: [
		"cms:text-base/6 cms:text-fg cms:select-none cms:in-data-required:not-data-[slot='control-label']:after:ms-1.5 cms:sm:text-sm/6",
		"cms:in-data-required:not-data-[slot='control-label']:after:text-danger-subtle-fg cms:in-data-required:not-data-[slot='control-label']:after:content-['*']",
		"cms:group-disabled:opacity-50 cms:in-disabled:pointer-events-none cms:in-disabled:opacity-50",
	],
});

export const descriptionStyles = tv({
	base: "cms:block cms:text-sm/6 cms:text-muted-fg cms:group-disabled:opacity-50 cms:in-disabled:opacity-50",
});

export const fieldErrorStyles = tv({
	base: "cms:block cms:text-sm/6 cms:text-danger-subtle-fg cms:group-disabled:opacity-50 cms:in-disabled:opacity-50 cms:forced-colors:text-[Mark]",
});

export const fieldStyles = tv({
	base: [
		"cms:inline-full",
		"cms:[&>[data-slot=control]+[data-slot=control]]:mbs-2",
		"cms:[&>[data-slot=label]+[data-slot=control]]:mbs-2",
		"cms:[&>[data-slot=label]+[slot='description']]:mbs-1",
		"cms:[&>[slot=description]+[data-slot=control]]:mbs-2",
		"cms:[&>[data-slot=control]+[slot=description]]:mbs-2",
		"cms:[&>[data-slot=control]+[slot=errorMessage]]:mbs-2",
		"cms:*:data-[slot=label]:font-medium",
		"cms:disabled:opacity-50 cms:in-disabled:opacity-50",
	],
});

export function Label({ className, htmlFor, slot, ...props }: LabelProps): ReactNode {
	const label = (
		<LabelPrimitive
			data-slot="label"
			htmlFor={htmlFor}
			slot={slot}
			{...props}
			className={labelStyles({ className })}
		/>
	);

	if (htmlFor != null && htmlFor !== "" && slot === undefined) {
		return <LabelContext.Provider value={null}>{label}</LabelContext.Provider>;
	}

	return label;
}

export function Description({ className, ...props }: TextProps): ReactNode {
	return <Text {...props} slot="description" className={descriptionStyles({ className })} />;
}

export function Fieldset({ className, ...props }: React.ComponentProps<"fieldset">): ReactNode {
	return (
		<fieldset
			className={twMerge(
				"cms:*:data-[slot=text]:mbs-1 cms:[&>*+[data-slot=control]]:mbs-6",
				className,
			)}
			{...props}
		/>
	);
}

export function FieldGroup({
	className,
	...props
}: React.ComponentPropsWithoutRef<"div">): ReactNode {
	return <div data-slot="control" className={twMerge("cms:space-y-6", className)} {...props} />;
}

export function FieldError({ className, ...props }: FieldErrorProps): ReactNode {
	return <FieldErrorPrimitive {...props} className={cx(fieldErrorStyles(), className)} />;
}

export function Legend({ className, ...props }: React.ComponentProps<"legend">): ReactNode {
	return (
		<legend
			data-slot="legend"
			{...props}
			className={twMerge(
				"cms:text-base/6 cms:font-semibold cms:data-disabled:opacity-50",
				className,
			)}
		/>
	);
}
