import { CircleAlertIcon, CircleCheckIcon, InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { twJoin } from "tailwind-merge";

import { twMerge } from "./class-names.ts";

export interface NoteProps extends React.HtmlHTMLAttributes<HTMLDivElement> {
	intent?: "default" | "info" | "warning" | "danger" | "success";
	indicator?: boolean;
}

export function Note({
	indicator = true,
	intent = "default",
	className,
	...props
}: NoteProps): ReactNode {
	const iconMap: Record<string, React.ElementType | null> = {
		info: InfoIcon,
		warning: CircleAlertIcon,
		danger: CircleAlertIcon,
		success: CircleCheckIcon,
		default: null,
	};

	const IconComponent = iconMap[intent] ?? null;

	return (
		<div
			data-slot="note"
			className={twMerge([
				"cms:grid cms:grid-cols-[auto_1fr] cms:overflow-hidden cms:rounded-lg cms:border cms:border-current/15 cms:p-4 cms:text-base/6 cms:backdrop-blur-2xl cms:inline-full cms:sm:text-sm/6",
				"cms:*:[a]:hover:underline cms:**:[strong]:font-medium",
				intent === "default" && "cms:bg-muted/50 cms:text-secondary-fg",
				intent === "info" &&
					"cms:bg-info-subtle cms:text-info-subtle-fg cms:**:[[class~='cms:text-muted-fg']]:text-info-subtle-fg/70",
				intent === "warning" &&
					"cms:bg-warning-subtle cms:text-warning-subtle-fg cms:**:[[class~='cms:text-muted-fg']]:text-warning-subtle-fg/80",
				intent === "danger" &&
					"cms:bg-danger-subtle cms:text-danger-subtle-fg cms:**:[[class~='cms:text-muted-fg']]:text-danger-subtle-fg/80",
				intent === "success" &&
					"cms:bg-success-subtle cms:text-success-subtle-fg cms:**:[[class~='cms:text-muted-fg']]:text-success-subtle-fg/80",
				className,
			])}
			{...props}
		>
			{IconComponent != null && indicator && (
				<div
					className={twJoin(
						"cms:me-3 cms:grid cms:place-content-center cms:rounded-full cms:border-2 cms:block-8 cms:inline-8",
						intent === "warning" && "cms:border-warning-subtle-fg/40",
						intent === "success" && "cms:border-success-subtle-fg/40",
						intent === "danger" && "cms:border-danger-subtle-fg/40",
						intent === "info" && "cms:border-info-subtle-fg/40",
					)}
				>
					<div
						className={twJoin(
							"cms:grid cms:place-content-center cms:rounded-full cms:border-2 cms:block-6 cms:inline-6",
							intent === "warning" && "cms:border-warning-subtle-fg/85",
							intent === "success" && "cms:border-success-subtle-fg/85",
							intent === "danger" && "cms:border-danger-subtle-fg/85",
							intent === "info" && "cms:border-info-subtle-fg/85",
						)}
					>
						<IconComponent className="cms:shrink-0 cms:block-5 cms:inline-5" />
					</div>
				</div>
			)}
			<div className="cms:text-pretty cms:group-has-[svg]:col-start-2">{props.children}</div>
		</div>
	);
}
