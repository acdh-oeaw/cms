import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Collection } from "react-aria-components/Collection";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import { Header } from "react-aria-components/Header";
import {
	ListBoxItem as ListBoxItemPrimitive,
	type ListBoxItemProps,
	ListBoxSection,
	type ListBoxSectionProps,
} from "react-aria-components/ListBox";
import { Separator, type SeparatorProps } from "react-aria-components/Separator";
import { Text, type TextProps } from "react-aria-components/Text";
import { twJoin } from "tailwind-merge";

import { tv, twMerge } from "./class-names.ts";
import { Keyboard } from "./keyboard.tsx";

const dropdownSectionStyles = tv({
	slots: {
		section: "cms:col-span-full cms:grid cms:grid-cols-[auto_1fr]",
		header:
			"cms:col-span-full cms:px-3 cms:py-2 cms:text-sm/6 cms:font-medium cms:text-muted-fg cms:sm:px-2.5 cms:sm:py-1.5 cms:sm:text-xs/3",
	},
});

const { section, header } = dropdownSectionStyles();

interface DropdownSectionProps<T> extends ListBoxSectionProps<T> {
	title?: string;
}

const DropdownSection = <T extends object>({
	className,
	children,
	...props
}: DropdownSectionProps<T>): ReactNode => (
	<ListBoxSection className={section({ className })}>
		{"title" in props && <Header className={header()}>{props.title}</Header>}
		<Collection items={props.items}>{children}</Collection>
	</ListBoxSection>
);

const DropdownLabel = ({ className, ...props }: TextProps): ReactNode => (
	<Text
		slot="label"
		className={twMerge("cms:col-start-2 cms:[&:has(+svg)]:pe-6", className)}
		{...props}
	/>
);

const dropdownItemStyles = tv({
	base: [
		"cms:[--me-icon:--spacing(2.5)] cms:min-inline-0 cms:sm:[--me-icon:--spacing(2)]",
		"cms:col-span-full cms:grid cms:grid-cols-[auto_1fr_1.5rem_0.5rem_auto] cms:px-3 cms:py-2 cms:sm:px-2.5 cms:sm:py-1.5 cms:supports-[grid-template-columns:subgrid]:grid-cols-subgrid",
		"cms:not-has-[[slot=description]]:items-center",
		"cms:group cms:relative cms:cursor-default cms:rounded-[calc(var(--cms-radius-lg)-(--spacing(1)))] cms:outline-0 cms:select-none",
		// text
		"cms:text-base/6 cms:text-fg cms:sm:text-sm/6 cms:forced-colors:text-[CanvasText]",
		// avatar
		"cms:*:data-[slot=avatar]:me-(--me-icon) cms:*:data-[slot=avatar]:[--avatar-size:--spacing(5)] cms:*:data-[slot=avatar]:*:me-(--me-icon) cms:sm:*:data-[slot=avatar]:[--avatar-size:--spacing(4)] cms:has-[[slot=description]]:*:data-[slot=avatar]:row-span-2",
		// icon
		"cms:*:[svg]:shrink-0 cms:*:[svg:not([data-slot='check-indicator'])]:col-start-1 cms:*:[svg:not([data-slot='check-indicator'])]:row-start-1 cms:*:[svg:not([data-slot='check-indicator'])]:-ms-0.5 cms:*:[svg:not([data-slot='check-indicator'])]:me-(--me-icon) cms:[&_svg:not([class*='text-'])]:text-muted-fg",
		"cms:sm:not-has-[[slot=description]]:*:[svg]:block-4 cms:sm:not-has-[[slot=description]]:*:[svg]:inline-4 cms:not-has-[[slot=description]]:*:[svg]:block-5 cms:not-has-[[slot=description]]:*:[svg]:inline-5",
		"cms:sm:has-[[slot=description]]:[&_svg:not([class*='w-'])]:inline-4 cms:has-[[slot=description]]:*:[svg]:block-lh cms:has-[[slot=description]]:[&_svg:not([class*='w-'])]:inline-5",
		"cms:[&>[slot=label]+svg:not([data-slot='check-indicator'])]:absolute cms:[&>[slot=label]+svg:not([data-slot='check-indicator'])]:inset-e-0 cms:[&>[slot=label]+svg:not([data-slot='check-indicator'])]:inset-bs-1",
		"cms:selected:[&>svg:not([data-slot='check-indicator']):has(+svg:not([data-slot='check-indicator']))]:absolute cms:selected:[&>svg:not([data-slot='check-indicator']):has(+svg:not([data-slot='check-indicator']))]:inset-e-0 cms:selected:[&>svg:not([data-slot='check-indicator']):has(+svg:not([data-slot='check-indicator']))]:inset-bs-1",
		"cms:selected:[&>svg:not([data-slot='check-indicator']):has(+[data-slot=avatar])]:absolute cms:selected:[&>svg:not([data-slot='check-indicator']):has(+[data-slot=avatar])]:inset-e-0 cms:selected:[&>svg:not([data-slot='check-indicator']):has(+[data-slot=avatar])]:inset-bs-1",
		"cms:selected:[&>[data-slot=avatar]+[slot=label]]:me-6 cms:selected:[&>[data-slot=avatar]+svg:not([data-slot='check-indicator'])+[slot=label]]:me-6 cms:selected:[&>svg:not([data-slot='check-indicator'])+[data-slot=avatar]+[slot=label]]:me-6 cms:selected:[&>svg:not([data-slot='check-indicator'])+[slot=label]]:me-6",
		// keyboard
		"cms:*:data-[slot=keyboard]:inset-e-3",
		// force color adjust
		"cms:forced-color-adjust-none cms:forced-colors:focus:bg-[Highlight] cms:forced-colors:focus:text-[HighlightText] cms:forced-colors:focus:*:[svg]:text-[HighlightText]",
	],
	variants: {
		intent: {
			danger: [
				"cms:text-danger-subtle-fg cms:focus:text-danger-subtle-fg cms:[&_svg:not([class*='text-'])]:text-danger-subtle-fg/70",
				"cms:*:[[slot=description]]:text-danger-subtle-fg/80 cms:focus:*:[[slot=description]]:text-danger-subtle-fg cms:focus:*:[[slot=label]]:text-danger-subtle-fg",
				"cms:focus:bg-danger-subtle cms:focus:text-danger-subtle-fg cms:focus:[&_svg:not([class*='text-'])]:text-danger-subtle-fg cms:forced-colors:focus:text-[Mark]",
				"cms:*:data-[slot=keyboard]:text-danger-subtle-fg/70 cms:focus:*:data-[slot=keyboard]:text-danger-subtle-fg",
			],
			warning: [
				"cms:text-warning-subtle-fg cms:focus:text-warning-subtle-fg cms:[&_svg:not([class*='text-'])]:text-warning-subtle-fg/70",
				"cms:*:[[slot=description]]:text-warning-subtle-fg/80 cms:focus:*:[[slot=description]]:text-warning-subtle-fg cms:focus:*:[[slot=label]]:text-warning-subtle-fg",
				"cms:focus:bg-warning-subtle cms:focus:text-warning-subtle-fg cms:focus:[&_svg:not([class*='text-'])]:text-warning-subtle-fg",
				"cms:*:data-[slot=keyboard]:text-warning-subtle-fg/70 cms:focus:*:data-[slot=keyboard]:text-warning-subtle-fg",
			],
		},
		isDisabled: {
			true: "cms:opacity-50 cms:forced-colors:text-[GrayText]",
		},
		isSelected: {
			true: "cms:[&_svg:not([class*='text-'])]:text-accent-fg",
		},
		isFocused: {
			true: [
				"cms:*:data-[slot=keyboard]:text-accent-fg cms:[&_svg:not([class*='text-'])]:text-accent-fg",
				"cms:bg-accent cms:text-accent-fg cms:forced-colors:bg-[Highlight] cms:forced-colors:text-[HighlightText]",
				"cms:*:[[slot=description]]:text-accent-fg cms:*:[[slot=label]]:text-accent-fg cms:[&_[class~='cms:text-muted-fg']]:text-accent-fg/80",
			],
		},
		isHovered: {
			true: [
				"cms:*:data-[slot=keyboard]:text-accent-fg cms:[&_svg:not([class*='text-'])]:text-accent-fg",
				"cms:bg-accent cms:text-accent-fg cms:forced-colors:bg-[Highlight] cms:forced-colors:text-[HighlightText]",
				"cms:*:[[slot=description]]:text-accent-fg cms:*:[[slot=label]]:text-accent-fg cms:[&_[class~='cms:text-muted-fg']]:text-accent-fg/80",
			],
		},
	},
});

interface DropdownItemProps extends ListBoxItemProps {
	intent?: "danger" | "warning";
}

const DropdownItem = ({ className, children, intent, ...props }: DropdownItemProps): ReactNode => {
	const textValue = typeof children === "string" ? children : undefined;
	return (
		<ListBoxItemPrimitive
			textValue={textValue}
			className={composeRenderProps(className, (className, renderProps) =>
				dropdownItemStyles({ ...renderProps, intent, className }),
			)}
			{...props}
		>
			{composeRenderProps(children, (children, { isSelected }) => (
				<>
					{isSelected && (
						<CheckIcon
							className={twJoin(
								"cms:-ms-0.5 cms:me-1.5 cms:shrink-0 cms:block-lh cms:inline-4",
								"cms:group-has-[svg:not([data-slot='check-indicator'])]:absolute cms:group-has-[svg:not([data-slot='check-indicator'])]:inset-e-0.5 cms:group-has-[svg:not([data-slot='check-indicator'])]:inset-bs-1/2 cms:group-has-[svg:not([data-slot='check-indicator'])]:-translate-y-1/2",
								"cms:group-has-data-[slot=avatar]:absolute cms:group-has-data-[slot=avatar]:inset-e-0.5 cms:group-has-data-[slot=avatar]:inset-bs-1/2 cms:group-has-data-[slot=avatar]:-translate-y-1/2",
							)}
							data-slot="check-indicator"
						/>
					)}
					{typeof children === "string" ? <DropdownLabel>{children}</DropdownLabel> : children}
				</>
			))}
		</ListBoxItemPrimitive>
	);
};

const DropdownDescription = ({ className, ...props }: TextProps): ReactNode => (
	<Text
		slot="description"
		className={twMerge("cms:col-start-2 cms:text-sm cms:font-normal cms:text-muted-fg", className)}
		{...props}
	/>
);

const DropdownSeparator = ({
	className,
	...props
}: Omit<SeparatorProps, "orientation">): ReactNode => (
	<Separator
		orientation="horizontal"
		className={twMerge("cms:col-span-full cms:-mx-1 cms:bg-fg/10 cms:block-px", className)}
		{...props}
	/>
);

const DropdownKeyboard = ({
	className,
	...props
}: React.ComponentProps<typeof Keyboard>): ReactNode => (
	<Keyboard
		className={twMerge(
			"cms:absolute cms:inset-e-2 cms:ps-2 cms:group-hover:text-primary-fg cms:group-focus:text-primary-fg",
			className,
		)}
		{...props}
	/>
);

/**
 * Note: This is not exposed component, but it's used in other components to render dropdowns.
 *
 * @internal
 */
export type { DropdownItemProps, DropdownSectionProps };
export {
	DropdownDescription,
	DropdownItem,
	DropdownKeyboard,
	DropdownLabel,
	DropdownSection,
	DropdownSeparator,
	dropdownItemStyles,
	dropdownSectionStyles,
};
