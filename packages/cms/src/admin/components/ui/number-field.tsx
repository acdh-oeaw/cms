import { MinusIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button, type ButtonProps } from "react-aria-components/Button";
import type { InputProps as PrimitiveInputProps } from "react-aria-components/Input";
import {
	NumberField as NumberFieldPrimitive,
	type NumberFieldProps,
} from "react-aria-components/NumberField";

import { fieldStyles } from "./field.tsx";
import { Input, InputGroup } from "./input.tsx";
import { cx } from "./primitive.ts";

const NumberField = ({ className, ...props }: NumberFieldProps): ReactNode => (
	<NumberFieldPrimitive {...props} data-slot="control" className={cx(fieldStyles(), className)} />
);

interface StepperButtonProps extends ButtonProps {
	slot: "increment" | "decrement";
	className?: string;
}

const StepperButton = ({ slot, className, ...props }: StepperButtonProps) => (
	<Button
		className={cx(
			"cms:inline-grid cms:place-content-center cms:text-muted-fg cms:enabled:hover:text-fg cms:pressed:text-fg",
			"cms:grow cms:bg-input/20 cms:block-full cms:inline-full cms:min-inline-11 cms:sm:min-inline-8.5 cms:pressed:bg-input/60",
			"cms:*:data-[slot=stepper-icon]:block-5 cms:*:data-[slot=stepper-icon]:inline-5 cms:sm:*:data-[slot=stepper-icon]:block-4 cms:sm:*:data-[slot=stepper-icon]:inline-4",
			"cms:disabled:pointer-events-none cms:disabled:opacity-50",
			className,
		)}
		slot={slot}
		{...props}
	>
		{slot === "increment" ? (
			<PlusIcon data-slot="stepper-icon" />
		) : (
			<MinusIcon data-slot="stepper-icon" />
		)}
	</Button>
);

interface InputProps extends PrimitiveInputProps {
	ref?: React.RefObject<HTMLInputElement>;
}

function NumberInput({ className, ...props }: InputProps): ReactNode {
	return (
		<InputGroup className="cms:[--input-gutter-end:--spacing(20)]">
			<Input className={cx("cms:tabular-nums", className)} {...props} />
			<div
				data-slot="text"
				className="cms:pointer-events-auto cms:inset-e-0 cms:p-px cms:in-disabled:pointer-events-none cms:in-disabled:opacity-50"
			>
				<div className="cms:flex cms:items-center cms:divide-x cms:overflow-hidden cms:rounded-e-[calc(var(--cms-radius-lg)-1px)] cms:border-s cms:block-full">
					<StepperButton slot="decrement" />
					<StepperButton slot="increment" />
				</div>
			</div>
		</InputGroup>
	);
}

export type { NumberFieldProps };
export { NumberField, NumberInput };
