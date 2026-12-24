import type { ReactNode } from "react";
import {
	type DialogProps,
	DialogTrigger as DialogTriggerPrimitive,
	type DialogTriggerProps,
} from "react-aria-components/Dialog";
import {
	ModalOverlay,
	type ModalOverlayProps,
	Modal as ModalPrimitive,
} from "react-aria-components/Modal";

import {
	Dialog,
	DialogBody,
	DialogClose,
	DialogCloseIcon,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "./dialog.tsx";
import { cx } from "./primitive.ts";

const Modal = (props: DialogTriggerProps): ReactNode => <DialogTriggerPrimitive {...props} />;

const sizes = {
	"2xs": "cms:sm:max-w-2xs",
	xs: "cms:sm:max-w-xs",
	sm: "cms:sm:max-w-sm",
	md: "cms:sm:max-w-md",
	lg: "cms:sm:max-w-lg",
	xl: "cms:sm:max-w-xl",
	"2xl": "cms:sm:max-w-2xl",
	"3xl": "cms:sm:max-w-3xl",
	"4xl": "cms:sm:max-w-4xl",
	"5xl": "cms:sm:max-w-5xl",
	fullscreen: "",
};

interface ModalContentProps
	extends
		Omit<ModalOverlayProps, "children">,
		Pick<DialogProps, "aria-label" | "aria-labelledby" | "role" | "children"> {
	size?: keyof typeof sizes;
	closeButton?: boolean;
	overlay?: Pick<ModalOverlayProps, "className">;
}

const ModalContent = ({
	className,
	isDismissable: isDismissableInternal,
	children,
	overlay,
	size = "md",
	role = "dialog",
	closeButton = true,
	...props
}: ModalContentProps): ReactNode => {
	const isDismissable = isDismissableInternal ?? role !== "alertdialog";
	return (
		<ModalOverlay
			data-slot="modal-overlay"
			isDismissable={isDismissable}
			className={cx(
				"cms:fixed cms:inset-s-0 cms:inset-bs-0 cms:z-50 cms:block-(--visual-viewport-height,100vh) cms:inline-screen",
				"cms:bg-bg/15 cms:backdrop-blur-[1px] cms:motion-reduce:backdrop-blur-none",
				"cms:grid cms:grid-rows-[1fr_auto] cms:justify-items-center cms:sm:grid-rows-[1fr_auto_3fr]",
				"cms:entering:animate-in cms:entering:duration-300 cms:entering:ease-out cms:entering:fade-in",
				"cms:exiting:animate-out cms:exiting:ease-in cms:exiting:fade-out",
				size === "fullscreen" ? "cms:md:p-3" : "cms:md:p-4",
				overlay?.className,
			)}
			{...props}
		>
			<ModalPrimitive
				data-slot="modal-content"
				className={cx(
					"cms:row-start-2 cms:text-start cms:align-middle cms:inline-full",
					"cms:[--visual-viewport-vertical-padding:16px]",
					size === "fullscreen"
						? "cms:**:data-[slot=dialog-body]:min-block-[calc(var(--visual-viewport-height)-var(--visual-viewport-vertical-padding)-var(--dialog-header-height)-var(--dialog-footer-height))] cms:sm:[--visual-viewport-vertical-padding:16px]"
						: "cms:sm:[--visual-viewport-vertical-padding:32px]",
					"cms:relative cms:overflow-hidden cms:bg-overlay cms:text-overlay-fg",
					"cms:rounded-t-2xl cms:ring cms:inset-shadow-xs cms:ring-muted-fg/25 cms:drop-shadow-xl cms:sm:rounded-2xl cms:dark:ring-border",
					sizes[size],
					"cms:entering:animate-in cms:entering:duration-300 cms:entering:ease-out cms:entering:slide-in-from-bottom cms:sm:entering:slide-in-from-bottom-0 cms:sm:entering:zoom-in-95",
					"cms:exiting:animate-out cms:exiting:ease-in cms:exiting:slide-out-to-bottom cms:sm:exiting:slide-out-to-bottom-0 cms:sm:exiting:zoom-out-95",
					className,
				)}
			>
				<Dialog role={role} aria-label={props["aria-label"] ?? undefined}>
					{(values) => (
						<>
							{typeof children === "function" ? children(values) : children}
							{closeButton && <DialogCloseIcon isDismissable={isDismissable} />}
						</>
					)}
				</Dialog>
			</ModalPrimitive>
		</ModalOverlay>
	);
};

const ModalTrigger = DialogTrigger;
const ModalHeader = DialogHeader;
const ModalTitle = DialogTitle;
const ModalDescription = DialogDescription;
const ModalFooter = DialogFooter;
const ModalBody = DialogBody;
const ModalClose = DialogClose;

export {
	Modal,
	ModalBody,
	ModalClose,
	ModalContent,
	ModalDescription,
	ModalFooter,
	ModalHeader,
	ModalTitle,
	ModalTrigger,
};
