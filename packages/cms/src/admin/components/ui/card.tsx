import type { ReactNode } from "react";

import { twMerge } from "./class-names.ts";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): ReactNode {
	return (
		<div
			data-slot="card"
			className={twMerge(
				"cms:group/card cms:flex cms:flex-col cms:gap-(--gutter) cms:rounded-lg cms:border cms:bg-card cms:py-(--gutter) cms:text-card-fg cms:shadow-xs cms:[--gutter:--spacing(6)] cms:**:data-[slot=table-header]:bg-muted/50 cms:**:[table]:overflow-hidden cms:has-[table:not(.ProseMirror_*)]:overflow-hidden cms:has-[table:not(.ProseMirror_*)]:**:data-[slot=card-footer]:pbs-0 cms:has-[table:not(.ProseMirror_*)]:not-has-data-[slot=card-footer]:pbe-0",
				className,
			)}
			{...props}
		/>
	);
}

export interface HeaderProps extends React.HTMLAttributes<HTMLDivElement> {
	title?: string;
	description?: string;
}

export function CardHeader({
	className,
	title,
	description,
	children,
	...props
}: HeaderProps): ReactNode {
	return (
		<div
			data-slot="card-header"
			className={twMerge(
				"cms:grid cms:auto-rows-min cms:grid-rows-[auto_auto] cms:items-start cms:gap-1 cms:px-(--gutter) cms:has-data-[slot=card-action]:grid-cols-[1fr_auto]",
				className,
			)}
			{...props}
		>
			{title != null && title !== "" && <CardTitle>{title}</CardTitle>}
			{description != null && description !== "" && (
				<CardDescription>{description}</CardDescription>
			)}
			{(title == null || title === "") && typeof children === "string" ? (
				<CardTitle>{children}</CardTitle>
			) : (
				children
			)}
		</div>
	);
}

export function CardTitle({ className, ...props }: React.ComponentProps<"div">): ReactNode {
	return (
		<div
			data-slot="card-title"
			className={twMerge(
				"cms:font-display cms:text-base/6 cms:font-semibold cms:text-balance",
				className,
			)}
			{...props}
		/>
	);
}

export function CardDescription({
	className,
	...props
}: React.HTMLAttributes<HTMLDivElement>): ReactNode {
	return (
		<div
			{...props}
			data-slot="card-description"
			className={twMerge(
				"cms:row-start-2 cms:text-sm/6 cms:text-pretty cms:text-muted-fg",
				className,
			)}
			{...props}
		/>
	);
}

export function CardAction({
	className,
	...props
}: React.HTMLAttributes<HTMLDivElement>): ReactNode {
	return (
		<div
			data-slot="card-action"
			className={twMerge(
				"cms:col-start-2 cms:row-span-2 cms:row-start-1 cms:self-start cms:justify-self-end",
				className,
			)}
			{...props}
		/>
	);
}

export function CardContent({
	className,
	...props
}: React.HTMLAttributes<HTMLDivElement>): ReactNode {
	return (
		<div
			data-slot="card-content"
			className={twMerge(
				"cms:px-(--gutter) cms:has-[table:not(.ProseMirror_*)]:border-bs",
				className,
			)}
			{...props}
		/>
	);
}

export function CardFooter({
	className,
	...props
}: React.HTMLAttributes<HTMLDivElement>): ReactNode {
	return (
		<div
			data-slot="card-footer"
			className={twMerge(
				"cms:flex cms:items-center cms:px-(--gutter) cms:group-has-[table:not(.ProseMirror_*)]/card:pbs-(--gutter) cms:[[class~='cms:border-t']]:pbs-6",
				className,
			)}
			{...props}
		/>
	);
}
