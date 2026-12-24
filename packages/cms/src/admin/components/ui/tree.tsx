import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import {
	TreeItemContent,
	type TreeItemContentProps,
	type TreeItemContentRenderProps,
	TreeItem as TreeItemPrimitive,
	type TreeItemProps,
	Tree as TreePrimitive,
	type TreeProps,
} from "react-aria-components/Tree";
import { twJoin } from "tailwind-merge";

import { twMerge } from "./class-names.ts";
import { Checkbox, CheckboxField } from "./checkbox.tsx";
import { cx } from "./primitive.ts";

const TreeIndicator = ({
	values,
}: {
	values: Pick<TreeItemContentRenderProps, "isDisabled" | "isExpanded">;
}): ReactNode => (
	<Button
		slot="chevron"
		isDisabled={values.isDisabled}
		className={twJoin(
			"cms:shrink-0 cms:content-center cms:text-muted-fg cms:hover:text-fg",
			values.isExpanded && "cms:text-fg",
		)}
	>
		<ChevronRightIcon
			data-slot="chevron"
			className={twJoin(
				"cms:transition-transform cms:duration-200 cms:ease-in-out cms:block-5 cms:inline-5 cms:sm:block-4 cms:sm:inline-4",
				values.isExpanded && "cms:rotate-90",
			)}
		/>
	</Button>
);

const Tree = <T extends object>({ className, ...props }: TreeProps<T>): ReactNode => (
	<TreePrimitive
		className={cx(
			twJoin(
				"cms:flex cms:cursor-default cms:flex-col cms:gap-y-2 cms:overflow-auto cms:outline-hidden cms:forced-color-adjust-none",
				"cms:[--tree-active-bg:var(--cms-color-primary-subtle)] cms:[--tree-active-fg:var(--cms-color-primary-subtle-fg)]",
			),
			className,
		)}
		{...props}
	/>
);

const TreeItem = <T extends object>({ className, ...props }: TreeItemProps<T>): ReactNode => (
	<TreeItemPrimitive
		className={cx(
			[
				"cms:shrink-0 cms:rounded-lg cms:px-2 cms:py-1.5 cms:pe-2",
				"cms:group/tree-item cms:relative cms:flex cms:rounded-lg cms:select-none cms:focus:outline-hidden",
				"cms:focus:bg-(--tree-active-bg) cms:focus:text-(--tree-active-fg) cms:focus:**:[[class~='cms:text-muted-fg']]:text-(--tree-active-fg)",
				"cms:**:data-[slot=avatar]:block-6 cms:**:data-[slot=avatar]:inline-6 cms:**:data-[slot=avatar]:*:block-6 cms:**:data-[slot=avatar]:*:inline-6 cms:sm:**:data-[slot=avatar]:block-5 cms:sm:**:data-[slot=avatar]:inline-5 cms:sm:**:data-[slot=avatar]:*:block-5 cms:sm:**:data-[slot=avatar]:*:inline-5",
				"cms:**:[svg]:shrink-0 cms:**:[svg]:block-5 cms:**:[svg]:inline-5 cms:sm:**:[svg]:block-4 cms:sm:**:[svg]:inline-4",
				"cms:**:[svg:not([data-slot=check-indicator]):not([data-slot=chevron])]:me-1",
				"cms:disabled:opacity-50",
				"href" in props ? "cms:cursor-pointer" : "cms:cursor-default",
			],
			className,
		)}
		{...props}
	/>
);

interface TreeContentProps extends TreeItemContentProps {
	className?: string;
}

const TreeContent = ({ className, children, ...props }: TreeContentProps): ReactNode => (
	<TreeItemContent {...props}>
		{(values) => (
			<div
				className={twMerge(
					"cms:relative cms:flex cms:items-center cms:gap-x-1 cms:truncate cms:text-sm/6 cms:inline-full cms:min-inline-0",
					className,
				)}
			>
				{values.allowsDragging === true && <Button className="cms:sr-only" slot="drag" />}
				{values.selectionMode === "multiple" && values.selectionBehavior === "toggle" && (
					<CheckboxField className="cms:gap-x-0" slot="selection">
						<Checkbox className="cms:col-span-1" />
					</CheckboxField>
				)}
				<div
					className={twJoin(
						"cms:relative cms:shrink-0 cms:inline-[calc(calc(var(--tree-item-level)-1)*(--spacing(5)))]",
						"cms:before:absolute cms:before:inset-0 cms:before:-ms-1 cms:before:bg-[repeating-linear-gradient(to_right,transparent_0,transparent_calc(var(--tree-item-level)-1px),var(--border)_calc(var(--tree-item-level)-1px),var(--border)_calc(var(--tree-item-level)))]",
					)}
				/>
				{values.hasChildItems ? (
					<TreeIndicator
						values={{
							isDisabled: values.isDisabled,
							isExpanded: values.isExpanded,
						}}
					/>
				) : (
					<span aria-hidden className="cms:block cms:shrink-0 cms:inline-5" />
				)}
				{typeof children === "function" ? children(values) : children}
			</div>
		)}
	</TreeItemContent>
);

export type { TreeItemProps, TreeProps };
export { Tree, TreeContent, TreeIndicator, TreeItem };
