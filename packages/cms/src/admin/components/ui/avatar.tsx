import type { ReactNode } from "react";

import { twMerge } from "./class-names.ts";

export interface AvatarProps {
	src?: string | null;
	initials?: string;
	alt?: string;
	className?: string;
	isSquare?: boolean;
	size?:
		| "xs"
		| "sm"
		| "md"
		| "lg"
		| "xl"
		| "2xl"
		| "3xl"
		| "4xl"
		| "5xl"
		| "6xl"
		| "7xl"
		| "8xl"
		| "9xl";
}

export function Avatar({
	src = null,
	isSquare = false,
	size = "md",
	initials,
	alt = "",
	className,
	...props
}: AvatarProps & React.ComponentPropsWithoutRef<"span">): ReactNode {
	return (
		<span
			data-slot="avatar"
			{...props}
			className={twMerge(
				"cms:inline-grid cms:shrink-0 cms:align-middle cms:outline-1 cms:-outline-offset-1 cms:outline-fg/(--ring-opacity) cms:[--avatar-radius:20%] cms:[--ring-opacity:20%] cms:block-(--avatar-size) cms:inline-(--avatar-size) cms:*:col-start-1 cms:*:row-start-1 cms:*:block-(--avatar-size) cms:*:inline-(--avatar-size)",
				size === "xs" && "cms:[--avatar-size:--spacing(5)]",
				size === "sm" && "cms:[--avatar-size:--spacing(6)]",
				size === "md" && "cms:[--avatar-size:--spacing(8)]",
				size === "lg" && "cms:[--avatar-size:--spacing(10)]",
				size === "xl" && "cms:[--avatar-size:--spacing(12)]",
				size === "2xl" && "cms:[--avatar-size:--spacing(14)]",
				size === "3xl" && "cms:[--avatar-size:--spacing(16)]",
				size === "4xl" && "cms:[--avatar-size:--spacing(20)]",
				size === "5xl" && "cms:[--avatar-size:--spacing(24)]",
				size === "6xl" && "cms:[--avatar-size:--spacing(28)]",
				size === "7xl" && "cms:[--avatar-size:--spacing(32)]",
				size === "8xl" && "cms:[--avatar-size:--spacing(36)]",
				size === "9xl" && "cms:[--avatar-size:--spacing(42)]",
				isSquare
					? "cms:rounded-(--avatar-radius) cms:*:rounded-(--avatar-radius)"
					: "cms:rounded-full cms:*:rounded-full",
				className,
			)}
		>
			{initials != null && initials !== "" && (
				<svg
					className="cms:fill-current cms:p-[5%] cms:text-[48px] cms:font-medium cms:uppercase cms:select-none cms:block-full cms:inline-full"
					viewBox="0 0 100 100"
					aria-hidden={alt ? undefined : "true"}
				>
					{alt && <title>{alt}</title>}
					<text
						x="50%"
						y="50%"
						alignmentBaseline="middle"
						dominantBaseline="middle"
						textAnchor="middle"
						dy=".125em"
					>
						{initials}
					</text>
				</svg>
			)}
			{src != null && src !== "" && (
				<img
					className="cms:object-cover cms:object-center cms:block-full cms:inline-full"
					src={src}
					alt={alt}
				/>
			)}
		</span>
	);
}
