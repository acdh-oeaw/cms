import { type ReactNode, createContext, use } from "react";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import { Group, type GroupProps } from "react-aria-components/Group";
import type { SeparatorProps } from "react-aria-components/Separator";
import {
	Toolbar as ToolbarPrimitive,
	type ToolbarProps as ToolbarPrimitiveProps,
} from "react-aria-components/Toolbar";

import { twMerge } from "./class-names.ts";
import { cx } from "./primitive.ts";
import { Separator } from "./separator.tsx";
import { Toggle, type ToggleProps } from "./toggle.tsx";

const ToolbarContext = createContext<ToolbarProps>({
	orientation: "horizontal",
	isCircle: false,
});

interface ToolbarProps extends ToolbarPrimitiveProps {
	isCircle?: boolean;
}

const Toolbar = ({
	orientation = "horizontal",
	isCircle,
	className,
	...props
}: ToolbarProps): ReactNode => (
	<ToolbarContext value={{ orientation, isCircle }}>
		<ToolbarPrimitive
			orientation={orientation}
			{...props}
			className={composeRenderProps(className, (className, { orientation }) =>
				twMerge(
					"cms:group cms:inline-flex cms:scrollbar-none cms:flex-row cms:gap-1.5 cms:bg-overlay cms:p-1.5 cms:inset-ring cms:inset-ring-border cms:[-ms-overflow-style:none] cms:[&::-webkit-scrollbar]:hidden",
					isCircle === true ? "cms:rounded-full" : "cms:rounded-lg",
					orientation === "horizontal"
						? "cms:scrollbar-none cms:flex-row cms:items-center cms:[-ms-overflow-style:none] cms:[&::-webkit-scrollbar]:hidden"
						: "cms:flex-col cms:items-start",
					className,
				),
			)}
		/>
	</ToolbarContext>
);

const ToolbarGroupContext = createContext<{ isDisabled?: boolean; isCircle?: boolean }>({});

interface ToolbarGroupProps extends GroupProps {}
const ToolbarGroup = ({ isDisabled, className, ...props }: ToolbarGroupProps): ReactNode => (
	<ToolbarGroupContext value={{ isDisabled }}>
		<Group
			className={cx(
				"cms:flex cms:gap-1.5 cms:group-orientation-horizontal:items-center cms:group-orientation-vertical:flex-col cms:group-orientation-vertical:items-start",
				className,
			)}
			{...props}
		>
			{props.children}
		</Group>
	</ToolbarGroupContext>
);

interface ToggleItemProps extends ToggleProps {}

const ToolbarItem = ({
	isDisabled,
	isCircle,
	size = "sm",
	intent = "outline",
	ref,
	className,
	...props
}: ToggleItemProps): ReactNode => {
	const context = use(ToolbarGroupContext);
	const { isCircle: contextCircle } = use(ToolbarContext);
	const effectiveIsDisabled = isDisabled === true || context.isDisabled === true;
	const effectiveIsCircle = isCircle === true || contextCircle === true;
	return (
		<Toggle
			intent={intent}
			size={size}
			ref={ref}
			data-slot="toolbar-item"
			className={cx(
				effectiveIsCircle ? "cms:rounded-full" : "cms:rounded-[calc(var(--cms-radius-lg)-1px)]",
				className,
			)}
			isDisabled={effectiveIsDisabled}
			{...props}
		/>
	);
};
type ToolbarSeparatorProps = SeparatorProps;
const ToolbarSeparator = ({ className, ...props }: ToolbarSeparatorProps): ReactNode => {
	const { orientation } = use(ToolbarContext);
	const reverseOrientation = orientation === "vertical" ? "horizontal" : "vertical";
	return (
		<Separator
			orientation={reverseOrientation}
			className={twMerge(
				reverseOrientation === "vertical" ? "cms:mx-0.5 cms:block-6" : "cms:my-0.5 cms:inline-8",
				className,
			)}
			{...props}
		/>
	);
};

export type { ToggleItemProps, ToolbarGroupProps, ToolbarProps, ToolbarSeparatorProps };
export { Toolbar, ToolbarGroup, ToolbarItem, ToolbarSeparator };
