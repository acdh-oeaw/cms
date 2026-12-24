import type { ReactNode } from "react";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import { DropZone as DropPrimitiveZone, type DropZoneProps } from "react-aria-components/DropZone";

import { twMerge } from "./class-names.ts";

export function DropZone({ className, ...props }: DropZoneProps): ReactNode {
	return (
		<DropPrimitiveZone
			className={composeRenderProps(className, (className, { isDropTarget }) =>
				twMerge(
					"cms:group/drop-zone cms:relative cms:z-10 cms:flex cms:items-center cms:justify-center cms:overflow-hidden cms:rounded-lg cms:border cms:border-dashed cms:p-6 cms:max-block-56",
					isDropTarget &&
						"cms:border-solid cms:border-primary cms:bg-primary/10 cms:ring-3 cms:ring-ring/20",
					className,
				),
			)}
			{...props}
		/>
	);
}
