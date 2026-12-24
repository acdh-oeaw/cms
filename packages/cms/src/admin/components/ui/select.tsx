import { ChevronsUpDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { ListBox, type ListBoxProps } from "react-aria-components/ListBox";
import type { PopoverProps } from "react-aria-components/Popover";
import {
	Select as SelectPrimitive,
	type SelectProps as SelectPrimitiveProps,
	SelectValue,
} from "react-aria-components/Select";
import { twJoin } from "tailwind-merge";

import {
	DropdownDescription,
	DropdownItem,
	DropdownLabel,
	DropdownSection,
	DropdownSeparator,
} from "./dropdown.tsx";
import { fieldStyles } from "./field.tsx";
import { PopoverContent } from "./popover.tsx";
import { cx } from "./primitive.ts";

interface SelectProps<
	T extends object,
	M extends "single" | "multiple" = "single",
> extends SelectPrimitiveProps<T, M> {
	items?: Iterable<T, M>;
}

const Select = <T extends object, M extends "single" | "multiple" = "single">({
	className,
	...props
}: SelectProps<T, M>): ReactNode => (
	<SelectPrimitive
		data-slot="control"
		className={cx(fieldStyles({ className: "cms:group/select" }), className)}
		{...props}
	/>
);

interface SelectListProps<T extends object> extends Omit<
	ListBoxProps<T>,
	"layout" | "orientation"
> {
	items?: Iterable<T>;
	popover?: Omit<PopoverProps, "children">;
}

const SelectContent = <T extends object>({
	items,
	className,
	popover,
	...props
}: SelectListProps<T>): ReactNode => (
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
		/>
	</PopoverContent>
);

interface SelectTriggerProps extends React.ComponentProps<typeof Button> {
	prefix?: React.ReactNode;
	className?: string;
}

const SelectTrigger = ({ children, className, ...props }: SelectTriggerProps): ReactNode => (
	<span data-slot="control" className="cms:relative cms:block cms:inline-full">
		<Button
			className={cx(
				"cms:group/select-trigger cms:flex cms:cursor-default cms:items-center cms:gap-x-2 cms:rounded-lg cms:border cms:border-input cms:bg-(--control-bg,transparent) cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:text-start cms:text-fg cms:outline-hidden cms:inline-full cms:min-inline-0 cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)] cms:sm:text-sm/6 cms:sm:*:text-sm/6 cms:dark:shadow-none",
				"cms:focus:border-ring/70 cms:focus:ring-3 cms:focus:ring-ring/20 cms:focus:enabled:hover:border-ring/80",
				"cms:enabled:hover:border-muted-fg/30",
				"cms:group-open/select:border-ring/70 cms:group-open/select:ring-3 cms:group-open/select:ring-ring/20",
				"cms:group-invalid/select:border-danger-subtle-fg/70 cms:group-invalid/select:ring-danger-subtle-fg/20 cms:group-invalid/select:enabled:hover:border-danger-subtle-fg/80 cms:group-focus/select:group-invalid/select:border-danger-subtle-fg/70 cms:group-focus/select:group-invalid/select:ring-danger-subtle-fg/20 cms:group-focus/select:group-invalid/select:enabled:hover:border-danger-subtle-fg/80 cms:group-open/select:invalid:border-danger-subtle-fg/70 cms:group-open/select:invalid:ring-3 cms:group-open/select:invalid:ring-danger-subtle-fg/20",
				"cms:forced-colors:[--btn-icon:ButtonText] cms:forced-colors:hover:[--btn-icon:ButtonText] cms:*:[svg]:shrink-0 cms:*:[svg]:self-center cms:*:[svg]:text-(--btn-icon) cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:focus-visible:*:[svg]:text-(--btn-icon-active)/80 cms:enabled:hover:*:[svg]:text-(--btn-icon-active)/90 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4 cms:pressed:*:[svg]:text-(--btn-icon-active)",
				"cms:*:data-[slot=loader]:shrink-0 cms:*:data-[slot=loader]:self-center cms:*:data-[slot=loader]:text-(--btn-icon) cms:*:data-[slot=loader]:block-5 cms:*:data-[slot=loader]:inline-5 cms:sm:*:data-[slot=loader]:block-4 cms:sm:*:data-[slot=loader]:inline-4",
				"cms:forced-colors:group-invalid/select:border-[Mark] cms:forced-colors:group-focus/select:border-[Highlight] cms:forced-colors:group-focus/select:group-invalid/select:border-[Mark]",
				"cms:group-disabled/select:bg-muted cms:group-disabled/select:opacity-50 cms:forced-colors:group-disabled/select:border-[GrayText] cms:forced-colors:group-disabled/select:text-[GrayText]",
				"cms:in-disabled:bg-muted cms:in-disabled:opacity-50 cms:forced-colors:in-disabled:border-[GrayText] cms:forced-colors:in-disabled:text-[GrayText]",
				"cms:dark:scheme-dark",
				className,
			)}
		>
			{(values) => (
				<>
					{props.prefix != null && <span className="cms:text-muted-fg">{props.prefix}</span>}
					{typeof children === "function" ? children(values) : children}

					{children == null && (
						<>
							<SelectValue
								data-slot="select-value"
								className={twJoin([
									"cms:truncate cms:text-start cms:data-placeholder:text-muted-fg cms:sm:text-sm/6 cms:**:[[slot=description]]:hidden",
									"cms:has-data-[slot=avatar]:grid cms:has-data-[slot=avatar]:grid-cols-[1fr_auto] cms:has-data-[slot=avatar]:items-center cms:has-data-[slot=avatar]:gap-x-2",
									"cms:has-[svg]:grid cms:has-[svg]:grid-cols-[1fr_auto] cms:has-[svg]:items-center cms:has-[svg]:gap-x-2",
									"cms:*:[svg]:block-5 cms:*:[svg]:inline-5 cms:sm:*:[svg]:block-4 cms:sm:*:[svg]:inline-4",
									"cms:*:mbs-0 cms:*:data-[slot=avatar]:[--avatar-size:--spacing(5)] cms:sm:*:data-[slot=avatar]:[--avatar-size:--spacing(4.5)]",
								])}
							/>
							<ChevronsUpDownIcon
								data-slot="chevron"
								className="cms:ms-auto cms:-me-1 cms:shrink-0 cms:text-muted-fg cms:block-5 cms:inline-5 cms:sm:block-4 cms:sm:inline-4"
							/>
						</>
					)}
				</>
			)}
		</Button>
	</span>
);

const SelectSection = DropdownSection;
const SelectSeparator = DropdownSeparator;
const SelectLabel = DropdownLabel;
const SelectDescription = DropdownDescription;
const SelectItem = DropdownItem;

export type { SelectProps, SelectTriggerProps };
export {
	Select,
	SelectContent,
	SelectDescription,
	SelectItem,
	SelectLabel,
	SelectSection,
	SelectSeparator,
	SelectTrigger,
};
