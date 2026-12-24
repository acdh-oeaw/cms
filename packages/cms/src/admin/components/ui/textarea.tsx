import type { ReactNode } from "react";
import {
	TextArea,
	type TextAreaProps as TextAreaPrimitiveProps,
} from "react-aria-components/TextArea";

import { cx } from "./primitive.ts";

interface TextAreaProps extends TextAreaPrimitiveProps {
	ref?: React.Ref<HTMLTextAreaElement>;
}
export function Textarea({ className, ref, ...props }: TextAreaProps): ReactNode {
	return (
		<span data-slot="control" className="cms:relative cms:block cms:inline-full">
			<TextArea
				{...props}
				ref={ref}
				className={cx(
					"cms:relative cms:block cms:field-sizing-content cms:appearance-none cms:rounded-lg cms:bg-(--control-bg,transparent) cms:px-[calc(--spacing(3.5)-1px)] cms:py-[calc(--spacing(2.5)-1px)] cms:inline-full cms:min-block-16 cms:sm:px-[calc(--spacing(3)-1px)] cms:sm:py-[calc(--spacing(1.5)-1px)]",
					"cms:text-base/6 cms:text-fg cms:placeholder:text-muted-fg cms:sm:text-sm/6",
					"cms:border cms:border-input cms:enabled:hover:border-muted-fg/30",
					"cms:outline-hidden cms:focus:border-ring/70 cms:focus:ring-3 cms:focus:ring-ring/20 cms:focus:enabled:hover:border-ring/80",
					"cms:invalid:border-danger-subtle-fg/70 cms:invalid:enabled:hover:border-danger-subtle-fg/80 cms:invalid:focus:enabled:hover:border-danger-subtle-fg/80 cms:focus:invalid:border-danger-subtle-fg/70 cms:focus:invalid:ring-danger-subtle-fg/20",
					"cms:disabled:bg-muted cms:forced-colors:in-disabled:text-[GrayText]",
					"cms:in-disabled:bg-muted cms:forced-colors:in-disabled:text-[GrayText]",
					"cms:dark:scheme-dark",
					className,
				)}
			/>
		</span>
	);
}
