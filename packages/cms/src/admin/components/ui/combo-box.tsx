import { ChevronsUpDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import {
	ComboBox as ComboBoxPrimitive,
	type ComboBoxProps as ComboBoxPrimitiveProps,
	ComboBoxValue as ComboBoxValuePrimitive,
	type ComboBoxValueProps,
} from "react-aria-components/ComboBox";
import type { InputProps } from "react-aria-components/Input";
import { ListBox, type ListBoxProps } from "react-aria-components/ListBox";
import type { PopoverProps } from "react-aria-components/Popover";

import { DropdownDescription, DropdownItem, DropdownLabel, DropdownSection } from "./dropdown.tsx";
import { fieldStyles } from "./field.tsx";
import { Input } from "./input.tsx";
import { PopoverContent } from "./popover.tsx";
import { cx } from "./primitive.ts";

interface ComboBoxProps<T extends object, M extends "single" | "multiple" = "single"> extends Omit<
	ComboBoxPrimitiveProps<T, M>,
	"children"
> {
	children: React.ReactNode;
}

const ComboBox = <T extends object, M extends "single" | "multiple" = "single">({
	className,
	...props
}: ComboBoxProps<T, M>): ReactNode => (
	<ComboBoxPrimitive data-slot="control" className={cx(fieldStyles(), className)} {...props} />
);

interface ComboBoxListProps<T extends object>
	extends Omit<ListBoxProps<T>, "layout" | "orientation">, Pick<PopoverProps, "placement"> {
	popover?: Omit<PopoverProps, "children">;
}

const ComboBoxContent = <T extends object>({
	children,
	items,
	className,
	popover,
	...props
}: ComboBoxListProps<T>): ReactNode => (
	<PopoverContent
		placement={popover?.placement ?? "bottom"}
		className={cx(
			"cms:overflow-hidden cms:min-inline-(--trigger-width) cms:*:data-[slot=popover-inner]:overflow-hidden",
			popover?.className,
		)}
		{...popover}
	>
		<ListBox
			layout="stack"
			orientation="vertical"
			className={cx(
				"cms:grid cms:grid-cols-[auto_1fr] cms:flex-col cms:gap-y-1 cms:overflow-y-auto cms:p-1 cms:outline-hidden cms:inline-full cms:max-block-[inherit] cms:*:[[role='group']+[role=group]]:mbs-4 cms:*:[[role='group']+[role=separator]]:mbs-1",
				className,
			)}
			items={items}
			{...props}
		>
			{children}
		</ListBox>
	</PopoverContent>
);

const ComboBoxInput = (props: InputProps): ReactNode => (
	<span
		data-slot="control"
		className="cms:relative cms:isolate cms:block cms:has-[[data-slot=icon]:last-child]:[&_input]:pe-10"
	>
		<Input {...props} />
		<Button className="cms:absolute cms:inset-e-0 cms:inset-bs-0 cms:grid cms:cursor-default cms:place-content-center cms:block-full cms:inline-11 cms:sm:inline-9">
			<ChevronsUpDownIcon
				data-slot="chevron"
				className="cms:-me-1 cms:text-muted-fg cms:block-5 cms:inline-5 cms:sm:block-4 cms:sm:inline-4"
			/>
		</Button>
	</span>
);

const ComboBoxSection = DropdownSection;
const ComboBoxItem = DropdownItem;
const ComboBoxLabel = DropdownLabel;
const ComboBoxDescription = DropdownDescription;
const ComboBoxValue = <T extends object>(props: ComboBoxValueProps<T>): ReactNode => (
	<ComboBoxValuePrimitive data-slot="control" {...props} />
);

export type { ComboBoxListProps, ComboBoxProps };
export {
	ComboBox,
	ComboBoxContent,
	ComboBoxDescription,
	ComboBoxInput,
	ComboBoxItem,
	ComboBoxLabel,
	ComboBoxSection,
	ComboBoxValue,
};
