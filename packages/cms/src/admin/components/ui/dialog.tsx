import { XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button as PrimitiveButton } from "react-aria-components/Button";
import { Dialog as PrimitiveDialog } from "react-aria-components/Dialog";
import { Heading, type HeadingProps } from "react-aria-components/Heading";
import type { TextProps } from "react-aria-components/Text";

import { twMerge } from "./class-names.ts";
import { Button, type ButtonProps } from "./button.tsx";
import { cx } from "./primitive.ts";

const Dialog = ({
	role = "dialog",
	className,
	...props
}: React.ComponentProps<typeof PrimitiveDialog>): ReactNode => (
	<PrimitiveDialog
		data-slot="dialog"
		role={role}
		className={twMerge(
			"cms:peer/dialog cms:group/dialog cms:relative cms:flex cms:flex-col cms:overflow-hidden cms:outline-hidden cms:[--gutter:--spacing(6)] cms:max-block-[calc(var(--visual-viewport-height)-var(--visual-viewport-vertical-padding))] cms:sm:[--gutter:--spacing(8)]",
			className,
		)}
		{...props}
	/>
);

const DialogTrigger = ({ className, ...props }: ButtonProps): ReactNode => (
	<PrimitiveButton className={cx("cms:cursor-pointer", className)} {...props} />
);

interface DialogTitleProps extends HeadingProps {
	ref?: React.Ref<HTMLHeadingElement>;
}
const DialogTitle = ({ className, ref, ...props }: DialogTitleProps): ReactNode => (
	<Heading
		slot="title"
		ref={ref}
		className={twMerge(
			"cms:text-lg/6 cms:font-semibold cms:text-balance cms:text-fg cms:sm:text-base/6",
			className,
		)}
		{...props}
	/>
);

interface DialogDescriptionProps extends TextProps {
	ref?: React.Ref<HTMLDivElement>;
}
const DialogDescription = ({ className, ref, ...props }: DialogDescriptionProps): ReactNode => (
	<p
		data-slot="description"
		className={twMerge(
			"cms:text-base/6 cms:text-pretty cms:text-muted-fg cms:group-disabled:opacity-50 cms:sm:text-sm/6",
			className,
		)}
		ref={ref}
		{...props}
	/>
);

interface DialogHeaderProps extends Omit<React.ComponentProps<"div">, "title"> {
	title?: string;
	description?: string;
}

const DialogHeader = ({ className, ...props }: DialogHeaderProps): ReactNode => (
	<div
		data-slot="dialog-header"
		className={twMerge(
			"cms:relative cms:space-y-1 cms:p-(--gutter) cms:pbe-[calc(var(--gutter)-(--spacing(3)))]",
			className,
		)}
	>
		{props.title != null && props.title !== "" && <DialogTitle>{props.title}</DialogTitle>}
		{props.description != null && props.description !== "" && (
			<DialogDescription>{props.description}</DialogDescription>
		)}
		{(props.title == null || props.title === "") && typeof props.children === "string" ? (
			<DialogTitle>{props.children}</DialogTitle>
		) : (
			props.children
		)}
	</div>
);

interface DialogBodyProps extends React.ComponentProps<"div"> {}
const DialogBody = ({ className, ...props }: DialogBodyProps): ReactNode => (
	<div
		data-slot="dialog-body"
		className={twMerge(
			"cms:isolate cms:flex cms:flex-1 cms:flex-col cms:overflow-auto cms:px-(--gutter) cms:py-1 cms:min-block-0",
			"cms:**:data-[slot=dialog-footer]:px-0 cms:**:data-[slot=dialog-footer]:pbs-0",
			className,
		)}
		{...props}
	/>
);

interface DialogFooterProps extends React.ComponentProps<"div"> {}
const DialogFooter = ({ className, ...props }: DialogFooterProps): ReactNode => (
	<div
		data-slot="dialog-footer"
		className={twMerge(
			"cms:isolate cms:mbs-auto cms:flex cms:flex-col-reverse cms:justify-end cms:gap-3 cms:p-(--gutter) cms:pbs-[calc(var(--gutter)-(--spacing(2)))] cms:sm:flex-row cms:group-not-has-data-[slot=dialog-body]/dialog:pbs-0 cms:group-not-has-data-[slot=dialog-body]/popover:pbs-0",
			className,
		)}
		{...props}
	/>
);

const DialogClose = ({ intent = "plain", ref, ...props }: ButtonProps): ReactNode => (
	<Button slot="close" ref={ref} intent={intent} {...props} />
);

interface CloseButtonIndicatorProps extends Omit<ButtonProps, "children"> {
	className?: string;
	isDismissable?: boolean | undefined;
}

const DialogCloseIcon = ({ className, ...props }: CloseButtonIndicatorProps): ReactNode =>
	props.isDismissable === true ? (
		<PrimitiveButton
			slot="close"
			className={cx(
				"cms:absolute cms:inset-e-1 cms:inset-bs-1 cms:z-50 cms:grid cms:place-content-center cms:rounded-xl cms:block-8 cms:inline-8 cms:hover:bg-secondary cms:focus:bg-secondary cms:focus:outline-hidden cms:focus-visible:ring-1 cms:focus-visible:ring-primary cms:sm:inset-e-2 cms:sm:inset-bs-2 cms:sm:rounded-md cms:sm:block-7 cms:sm:inline-7",
				className,
			)}
		>
			<XIcon className="cms:block-4 cms:inline-4" />
		</PrimitiveButton>
	) : null;

export type {
	CloseButtonIndicatorProps,
	DialogBodyProps,
	DialogDescriptionProps,
	DialogFooterProps,
	DialogHeaderProps,
	DialogTitleProps,
};
export {
	Dialog,
	DialogBody,
	DialogClose,
	DialogCloseIcon,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
};
