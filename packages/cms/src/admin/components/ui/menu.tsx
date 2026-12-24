import { CheckIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button, type ButtonProps } from "react-aria-components/Button";
import { Collection } from "react-aria-components/Collection";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import { Header } from "react-aria-components/Header";
import {
	MenuItem as MenuItemPrimitive,
	type MenuItemProps as MenuItemPrimitiveProps,
	Menu as MenuPrimitive,
	type MenuProps as MenuPrimitiveProps,
	MenuSection as MenuSectionPrimitive,
	type MenuSectionProps as MenuSectionPrimitiveProps,
	MenuTrigger as MenuTriggerPrimitive,
	type MenuTriggerProps as MenuTriggerPrimitiveProps,
	SubmenuTrigger as SubmenuTriggerPrimitive,
	type SubmenuTriggerProps,
} from "react-aria-components/Menu";
import type { VariantProps } from "tailwind-variants";

import { tv, twMerge } from "./class-names.ts";
import {
	DropdownDescription,
	DropdownKeyboard,
	DropdownLabel,
	DropdownSeparator,
	dropdownItemStyles,
	dropdownSectionStyles,
} from "./dropdown.tsx";
import { PopoverContent, type PopoverContentProps } from "./popover.tsx";
import { cx } from "./primitive.ts";

const Menu = (props: MenuTriggerPrimitiveProps): ReactNode => <MenuTriggerPrimitive {...props} />;

const MenuSubMenu = ({ delay = 0, ...props }: SubmenuTriggerProps): ReactNode => (
	<SubmenuTriggerPrimitive {...props} delay={delay}>
		{props.children}
	</SubmenuTriggerPrimitive>
);

interface MenuTriggerProps extends ButtonProps {
	ref?: React.Ref<HTMLButtonElement>;
}

const MenuTrigger = ({ className, ref, ...props }: MenuTriggerProps): ReactNode => (
	<Button
		ref={ref}
		data-slot="menu-trigger"
		className={cx(
			"cms:relative cms:inline cms:text-start cms:outline-hidden cms:focus-visible:ring-1 cms:focus-visible:ring-primary",
			"cms:*:data-[slot=chevron]:block-5 cms:*:data-[slot=chevron]:inline-5 cms:sm:*:data-[slot=chevron]:block-4 cms:sm:*:data-[slot=chevron]:inline-4",
			className,
		)}
		{...props}
	/>
);

interface MenuContentProps<T>
	extends MenuPrimitiveProps<T>, Pick<PopoverContentProps, "placement"> {
	className?: string;
	popover?: Pick<
		PopoverContentProps,
		| "arrow"
		| "className"
		| "placement"
		| "offset"
		| "crossOffset"
		| "arrowBoundaryOffset"
		| "triggerRef"
		| "isOpen"
		| "onOpenChange"
		| "shouldFlip"
		| "isNonModal"
		| "trigger"
		| "getTargetRect"
	>;
}

const menuContentStyles = tv({
	base: "cms:grid cms:grid-cols-[auto_minmax(0,1fr)] cms:gap-y-1 cms:overflow-x-hidden cms:overflow-y-auto cms:overscroll-contain cms:p-1 cms:outline-hidden cms:[clip-path:inset(0_0_0_0_round_calc(var(--cms-radius-xl)-(--spacing(1))))] cms:max-block-[inherit] cms:[&>[data-slot=menu-section]+[data-slot=menu-section]:not([class*='mt-']):not([class*='my-'])]:mbs-3",
});

const MenuContent = <T extends object>({
	className,
	placement,
	popover,
	...props
}: MenuContentProps<T>): ReactNode => (
	<PopoverContent
		className={cx(
			"cms:min-inline-32 cms:*:data-[slot=popover-inner]:overflow-hidden",
			popover?.className,
		)}
		placement={placement}
		{...popover}
	>
		<MenuPrimitive
			data-slot="menu-content"
			className={menuContentStyles({ className })}
			{...props}
		/>
	</PopoverContent>
);

interface MenuItemProps extends MenuItemPrimitiveProps, VariantProps<typeof dropdownItemStyles> {}

const MenuItem = ({ className, intent, children, ...props }: MenuItemProps): ReactNode => {
	const textValue = props.textValue ?? (typeof children === "string" ? children : undefined);
	return (
		<MenuItemPrimitive
			data-slot="menu-item"
			className={composeRenderProps(className, (className, { hasSubmenu, ...renderProps }) =>
				dropdownItemStyles({
					...renderProps,
					intent,
					className: hasSubmenu
						? twMerge(
								intent === "danger" && "cms:open:bg-danger-subtle cms:open:text-danger-subtle-fg",
								intent === "warning" &&
									"cms:open:bg-warning-subtle cms:open:text-warning-subtle-fg",
								intent === undefined &&
									"cms:open:bg-accent cms:open:text-accent-fg cms:open:*:[[class~='cms:text-muted-fg']]:text-accent-fg cms:open:*:[svg]:text-accent-fg",
								className,
							)
						: className,
				}),
			)}
			textValue={textValue}
			{...props}
		>
			{(values) => (
				<>
					{values.isSelected && ["single", "multiple"].includes(values.selectionMode) && (
						<CheckIcon />
					)}

					{typeof children === "function" ? children(values) : children}

					{values.hasSubmenu && (
						<ChevronRightIcon
							data-slot="chevron"
							className="cms:absolute cms:inset-e-0 cms:-translate-y-1/2 cms:block-4 cms:inline-4"
							style={{
								top: "calc(var(--cms-spacing) * 3)",
							}}
						/>
					)}
				</>
			)}
		</MenuItemPrimitive>
	);
};

export interface MenuHeaderProps extends React.ComponentProps<typeof Header> {
	separator?: boolean;
}

const MenuHeader = ({ className, separator = false, ...props }: MenuHeaderProps): ReactNode => (
	<Header
		className={twMerge(
			"cms:col-span-full cms:px-2.5 cms:py-2 cms:text-base cms:font-medium cms:sm:text-sm",
			separator && "cms:-mx-1 cms:border-be cms:sm:px-3 cms:sm:pbe-2.5",
			className,
		)}
		{...props}
	/>
);

const { section, header } = dropdownSectionStyles();

interface MenuSectionProps<T> extends MenuSectionPrimitiveProps<T> {
	ref?: React.Ref<HTMLDivElement>;
	label?: string;
}

const MenuSection = <T extends object>({
	className,
	children,
	ref,
	...props
}: MenuSectionProps<T>): ReactNode => (
	<MenuSectionPrimitive
		data-slot="menu-section"
		ref={ref}
		className={section({ className })}
		{...props}
	>
		{"label" in props && <Header className={header()}>{props.label}</Header>}
		<Collection items={props.items}>{children}</Collection>
	</MenuSectionPrimitive>
);

const MenuSeparator = DropdownSeparator;
const MenuShortcut = DropdownKeyboard;
const MenuLabel = DropdownLabel;
const MenuDescription = DropdownDescription;

export type { MenuContentProps, MenuItemProps, MenuSectionProps, MenuTriggerProps };
export {
	Menu,
	MenuContent,
	MenuDescription,
	MenuHeader,
	MenuItem,
	MenuLabel,
	MenuSection,
	MenuSeparator,
	MenuShortcut,
	MenuSubMenu,
	MenuTrigger,
	menuContentStyles,
};
