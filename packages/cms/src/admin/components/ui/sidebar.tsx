import { ChevronDownIcon } from "lucide-react";
import {
	type ReactNode,
	createContext,
	use,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button as ButtonPrimitive, type ButtonProps } from "react-aria-components/Button";
import { composeRenderProps } from "react-aria-components/composeRenderProps";
import {
	Disclosure,
	DisclosurePanel,
	type DisclosurePanelProps,
	type DisclosureProps,
} from "react-aria-components/Disclosure";
import { DisclosureGroup, type DisclosureGroupProps } from "react-aria-components/DisclosureGroup";
import { Heading } from "react-aria-components/Heading";
import type { LinkProps, LinkRenderProps } from "react-aria-components/Link";
import {
	NavigationTree,
	NavigationTreeItem,
	NavigationTreeItemContent,
	type NavigationTreeItemContentProps,
	type NavigationTreeItemProps,
	type NavigationTreeProps,
} from "react-aria-components/NavigationTree";
import {
	Separator,
	type SeparatorProps as SidebarSeparatorProps,
} from "react-aria-components/Separator";
import { twJoin } from "tailwind-merge";

import { twMerge } from "./class-names.ts";
import { Button } from "./button.tsx";
import { Link } from "./link.tsx";
import { cx } from "./primitive.ts";
import { SheetContent } from "./sheet.tsx";
import { Tooltip, TooltipContent } from "./tooltip.tsx";
import { TreeIndicator } from "./tree.tsx";
import { useIsMobile } from "./use-mobile.ts";

const SIDEBAR_WIDTH = "17rem";
const SIDEBAR_WIDTH_DOCK = "3.25rem";
const SIDEBAR_COOKIE_NAME = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

interface SidebarContextProps {
	state: "expanded" | "collapsed";
	open: boolean;
	setOpen: (open: boolean) => void;
	isOpenOnMobile: boolean;
	setIsOpenOnMobile: (open: boolean) => void;
	isMobile: boolean;
	toggleSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextProps | null>(null);

const useSidebar = (): SidebarContextProps => {
	const context = use(SidebarContext);
	if (!context) {
		throw new Error("useSidebar must be used within a SidebarProvider.");
	}

	return context;
};

interface SidebarProviderProps extends React.ComponentProps<"div"> {
	defaultOpen?: boolean;
	isOpen?: boolean;
	shortcut?: string;
	onOpenChange?: (open: boolean) => void;
}

const SidebarProvider = ({
	defaultOpen = true,
	isOpen: openProp,
	onOpenChange: setOpenProp,
	className,
	style,
	children,
	shortcut = "b",
	ref,
	...props
}: SidebarProviderProps): ReactNode => {
	const [openMobile, setOpenMobile] = useState(false);

	const [internalOpenState, setInternalOpenState] = useState(defaultOpen);
	const open = openProp ?? internalOpenState;
	const setOpen = useCallback(
		(value: boolean | ((value: boolean) => boolean)) => {
			const openState = typeof value === "function" ? value(open) : value;

			if (setOpenProp) {
				setOpenProp(openState);
			} else {
				setInternalOpenState(openState);
			}

			document.cookie = `${SIDEBAR_COOKIE_NAME}=${String(openState)}; path=/; max-age=${String(SIDEBAR_COOKIE_MAX_AGE)}`;
		},
		[setOpenProp, open],
	);

	const isMobile = useIsMobile();
	const isMobileRef = useRef(isMobile);
	isMobileRef.current = isMobile;

	const toggleSidebar = useCallback(() => {
		if (isMobileRef.current) {
			setOpenMobile((prev) => !prev);
		} else {
			setOpen((prev) => !prev);
		}
	}, [setOpen]);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === shortcut && (event.metaKey || event.ctrlKey)) {
				const activeElement = document.activeElement;

				const isInTextInput =
					activeElement instanceof HTMLInputElement ||
					activeElement instanceof HTMLTextAreaElement ||
					activeElement?.getAttribute("contenteditable") === "true" ||
					activeElement?.getAttribute("role") === "textbox";

				if (!isInTextInput) {
					event.preventDefault();
					toggleSidebar();
				}
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => {
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [toggleSidebar, shortcut]);

	const state = open ? "expanded" : "collapsed";

	const contextValue = useMemo<SidebarContextProps>(() => {
		return {
			state,
			open,
			setOpen,
			isMobile,
			isOpenOnMobile: openMobile,
			setIsOpenOnMobile: setOpenMobile,
			toggleSidebar,
		};
	}, [state, open, setOpen, isMobile, openMobile, toggleSidebar]);

	return (
		<SidebarContext value={contextValue}>
			<div
				style={
					{
						"--sidebar-width": SIDEBAR_WIDTH,
						"--sidebar-width-dock": SIDEBAR_WIDTH_DOCK,
						...style,
					} as React.CSSProperties
				}
				className={twMerge(
					"cms:@container cms:**:[svg]:shrink-0",
					"cms:flex cms:text-sidebar-fg cms:inline-full",
					"cms:group/sidebar-root cms:peer/sidebar-root cms:dark:has-data-[intent=inset]:bg-bg cms:has-data-[intent=inset]:bg-sidebar",
					className,
				)}
				ref={ref}
				{...props}
			>
				{children}
			</div>
		</SidebarContext>
	);
};

interface SidebarProps extends React.ComponentProps<"div"> {
	intent?: "default" | "float" | "inset";
	collapsible?: "hidden" | "dock" | "none";
	side?: "left" | "right";
}

const Sidebar = ({
	children,
	collapsible = "hidden",
	side = "left",
	intent = "default",
	className,
	...props
}: SidebarProps): ReactNode => {
	const { isMobile, state, isOpenOnMobile, setIsOpenOnMobile } = useSidebar();
	if (collapsible === "none") {
		return (
			<div
				data-intent={intent}
				data-collapsible="none"
				data-slot="sidebar"
				className={twMerge(
					"cms:flex cms:flex-col cms:bg-sidebar cms:text-sidebar-fg cms:block-full cms:inline-(--sidebar-width)",
					className,
				)}
				{...props}
			>
				{children}
			</div>
		);
	}

	if (isMobile) {
		return (
			<>
				<span className="cms:sr-only" aria-hidden data-intent={intent} />
				<SheetContent
					isOpen={isOpenOnMobile}
					onOpenChange={setIsOpenOnMobile}
					data-slot="sidebar"
					data-intent="default"
					className="cms:[--sidebar-width:18rem] cms:inline-(--sidebar-width) cms:entering:blur-in cms:exiting:blur-out cms:has-data-[slot=calendar]:[--sidebar-width:23rem]"
					position={side}
				>
					<Heading slot="title" className="cms:sr-only">
						Sidebar
					</Heading>
					{children}
				</SheetContent>
			</>
		);
	}

	return (
		<div
			data-state={state}
			data-collapsible={state === "collapsed" ? collapsible : ""}
			data-intent={intent}
			data-side={side}
			data-slot="sidebar"
			className="cms:group cms:peer cms:hidden cms:text-sidebar-fg cms:md:block"
			{...props}
		>
			<div
				data-slot="sidebar-gap"
				aria-hidden="true"
				className={twMerge([
					"cms:inline-(--sidebar-width) cms:group-data-[collapsible=hidden]:inline-0",
					"cms:group-data-[side=right]:-rotate-180",
					"cms:relative cms:bg-transparent cms:transition-[width] cms:duration-200 cms:ease-linear cms:block-svh",
					intent === "default" && "cms:group-data-[collapsible=dock]:inline-(--sidebar-width-dock)",
					intent === "float" &&
						"cms:group-data-[collapsible=dock]:inline-[calc(var(--sidebar-width-dock)+(--spacing(4)))]",
					intent === "inset" &&
						"cms:group-data-[collapsible=dock]:inline-[calc(var(--sidebar-width-dock)+(--spacing(2)))]",
				])}
			/>
			<div
				data-slot="sidebar-container"
				className={twMerge(
					"cms:fixed cms:inset-y-0 cms:z-10 cms:hidden cms:bg-sidebar cms:inline-(--sidebar-width) cms:md:flex cms:not-has-data-[slot=sidebar-footer]:pbe-2",
					"cms:transition-[left,right,width] cms:duration-200 cms:ease-linear",
					side === "left" &&
						"cms:inset-s-0 cms:group-data-[collapsible=hidden]:-inset-s-(--sidebar-width)",
					side === "right" &&
						"cms:inset-e-0 cms:group-data-[collapsible=hidden]:-inset-e-(--sidebar-width)",
					intent === "float" &&
						"cms:bg-bg cms:p-2 cms:group-data-[collapsible=dock]:inline-[calc(--spacing(4)+2px)]",
					intent === "inset" &&
						"cms:dark:bg-bg cms:group-data-[collapsible=dock]:inline-[calc(var(--sidebar-width-dock)+(--spacing(2))+2px)]",
					intent === "default" && [
						"cms:group-data-[collapsible=dock]:inline-(--sidebar-width-dock)",
						"cms:border-sidebar-border cms:group-data-[side=left]:border-e cms:group-data-[side=right]:border-s",
					],
					className,
				)}
			>
				<div
					data-sidebar="default"
					data-slot="sidebar-inner"
					className={twJoin(
						"cms:flex cms:flex-col cms:text-sidebar-fg cms:block-full cms:inline-full",
						"cms:group-data-[intent=float]:rounded-lg cms:group-data-[intent=float]:border cms:group-data-[intent=float]:border-sidebar-border cms:group-data-[intent=float]:bg-sidebar cms:group-data-[intent=float]:shadow-xs",
					)}
				>
					{children}
				</div>
			</div>
		</div>
	);
};

const SidebarHeader = ({ className, ref, ...props }: React.ComponentProps<"div">): ReactNode => {
	const { state } = useSidebar();
	return (
		<div
			ref={ref}
			data-slot="sidebar-header"
			className={twMerge(
				"cms:flex cms:flex-col cms:gap-2 cms:p-2.5 cms:[[class~='cms:border-b']]:border-sidebar-border",
				"cms:in-data-[intent=inset]:p-4",
				state === "collapsed" ? "cms:items-center cms:p-2.5" : "cms:p-4",
				className,
			)}
			{...props}
		/>
	);
};

const SidebarFooter = ({ className, ...props }: React.ComponentProps<"div">): ReactNode => (
	<div
		data-slot="sidebar-footer"
		className={twMerge([
			"cms:mbs-auto cms:flex cms:shrink-0 cms:items-center cms:justify-center cms:p-4 cms:**:data-[slot=chevron]:text-muted-fg",
			"cms:in-data-[intent=inset]:px-6 cms:in-data-[intent=inset]:py-4",
			className,
		])}
		{...props}
	/>
);

const SidebarContent = ({ className, ...props }: React.ComponentProps<"div">): ReactNode => {
	const { state } = useSidebar();
	const [isAtBottom, setIsAtBottom] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const el = ref.current;
		if (!el) {
			return;
		}

		const check = () => {
			const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 1;
			setIsAtBottom(atBottom);
		};

		check();
		el.addEventListener("scroll", check, { passive: true });

		const observer = new ResizeObserver(check);
		observer.observe(el);

		return () => {
			el.removeEventListener("scroll", check);
			observer.disconnect();
		};
	}, []);

	return (
		<div
			ref={ref}
			data-slot="sidebar-content"
			className={twMerge(
				"cms:flex cms:flex-1 cms:scroll-mbe-96 cms:flex-col cms:overflow-auto cms:min-block-0 cms:*:data-[slot=sidebar-section]:border-s-0",
				state === "collapsed" ? "cms:items-center" : !isAtBottom && "cms:mask-b-from-95%",
				className,
			)}
			{...props}
		>
			{props.children}
		</div>
	);
};

const SidebarSectionGroup = ({
	className,
	...props
}: React.ComponentProps<"section">): ReactNode => {
	const { state, isMobile } = useSidebar();
	const collapsed = state === "collapsed" && !isMobile;
	return (
		<section
			data-slot="sidebar-section-group"
			className={twMerge(
				"cms:flex cms:flex-col cms:gap-y-0.5 cms:inline-full cms:min-inline-0",
				collapsed && "cms:items-center cms:justify-center",
				className,
			)}
			{...props}
		/>
	);
};

interface SidebarSectionProps extends React.ComponentProps<"div"> {
	label?: string;
}

/**
 * A labelled section is a group named by its label - not a `<header>`, which outside of e.g. an article is the page's
 * banner landmark.
 */
const SidebarSection = ({ className, ...props }: SidebarSectionProps): ReactNode => {
	const { state } = useSidebar();
	const labelId = useId();
	const hasLabel = state !== "collapsed" && "label" in props;
	return (
		<div
			data-slot="sidebar-section"
			{...(hasLabel ? { role: "group", "aria-labelledby": labelId } : {})}
			className={twMerge(
				"cms:col-span-full cms:flex cms:flex-col cms:gap-y-0.5 cms:min-inline-0 cms:**:data-[slot=sidebar-section]:**:gap-y-0",
				"cms:p-4 cms:in-data-[state=collapsed]:p-2",
				className,
			)}
			{...props}
		>
			{hasLabel && (
				<div
					id={labelId}
					className="cms:mbe-1 cms:flex cms:shrink-0 cms:items-center cms:rounded-md cms:px-2 cms:text-xs/6 cms:text-sidebar-fg/70 cms:ring-sidebar-ring cms:transition-[margin,opa] cms:duration-200 cms:ease-linear cms:outline-none cms:*:[svg]:shrink-0 cms:*:[svg]:block-4 cms:*:[svg]:inline-4 cms:group-data-[collapsible=dock]:-mbs-8 cms:group-data-[collapsible=dock]:opacity-0"
				>
					{props.label}
				</div>
			)}
			<div
				data-slot="sidebar-section-inner"
				className="cms:grid cms:grid-cols-[auto_1fr] cms:gap-y-0.5 cms:*:data-[slot=control]:col-span-full cms:in-data-[state=collapsed]:gap-y-1.5"
			>
				{props.children}
			</div>
		</div>
	);
};

interface SidebarItemProps extends Omit<React.ComponentProps<typeof Link>, "children"> {
	isCurrent?: boolean;
	children?:
		| React.ReactNode
		| ((
				values: LinkRenderProps & { defaultChildren: React.ReactNode; isCollapsed: boolean },
		  ) => React.ReactNode);
	tooltip?: string | React.ComponentProps<typeof TooltipContent>;
}

const SidebarItem = ({
	isCurrent,
	tooltip,
	children,
	className,
	ref,
	...props
}: SidebarItemProps): ReactNode => {
	const { state, isMobile } = useSidebar();
	const isCollapsed = state === "collapsed" && !isMobile;
	const link = (
		<Link
			ref={ref}
			data-slot="sidebar-item"
			aria-current={isCurrent === true ? "page" : undefined}
			className={composeRenderProps(
				className,
				(className, { isFocusVisible, isPressed, isHovered, isDisabled }) =>
					twMerge(
						"cms:items-center cms:rounded-lg cms:p-2 cms:text-start cms:text-base/6 cms:font-medium cms:text-sidebar-fg cms:inline-full cms:min-inline-0 cms:has-[a]:p-0",
						"cms:group/sidebar-item cms:relative cms:col-span-full cms:overflow-hidden cms:focus-visible:outline-hidden",
						"cms:grid cms:grid-cols-[auto_1fr_1.5rem_0.5rem_auto] cms:sm:text-sm/5 cms:**:last:[svg]:ms-auto cms:supports-[grid-template-columns:subgrid]:grid-cols-subgrid",
						// icon
						"cms:sm:[&_svg:not([class*='size-'])]:block-4 cms:sm:[&_svg:not([class*='size-'])]:inline-4 cms:**:[svg]:shrink-0 cms:[&_svg:not([class*='size-'])]:block-5 cms:[&_svg:not([class*='size-'])]:inline-5 cms:[&_svg:not([class*='text-'])]:text-muted-fg",
						"cms:**:last:[svg]:block-5 cms:**:last:[svg]:inline-5 cms:sm:**:last:[svg]:block-4 cms:sm:**:last:[svg]:inline-4",
						"cms:[&:has(svg+[data-slot=sidebar-label])_svg:has(+[data-slot=sidebar-label])]:me-2",

						// avatar
						"cms:**:data-[slot=avatar]:[--avatar-size:--spacing(5)]",
						"cms:[&:has([data-slot=avatar]+[data-slot=sidebar-label])_[data-slot=avatar]:has(+[data-slot=sidebar-label])]:me-2",
						"cms:[--sidebar-current-bg:var(--cms-color-sidebar-primary)] cms:[--sidebar-current-fg:var(--cms-color-sidebar-primary-fg)]",
						isCurrent === true &&
							"cms:font-medium cms:text-(--sidebar-current-fg) cms:hover:bg-(--sidebar-current-bg) cms:hover:text-(--sidebar-current-fg) cms:hover:[&_svg:not([class*='text-'])]:text-(--sidebar-current-fg) cms:[&_[class~='cms:text-muted-fg']]:text-fg/80 cms:[&_svg:not([class*='text-'])]:text-(--sidebar-current-fg)",
						isFocusVisible && "cms:inset-ring cms:inset-ring-sidebar-ring cms:outline-hidden",
						isPressed &&
							"cms:bg-sidebar-accent cms:text-sidebar-accent-fg cms:[&_svg:not([class*='text-'])]:text-sidebar-accent-fg",
						isHovered &&
							"cms:bg-sidebar-accent cms:text-sidebar-accent-fg cms:[&_svg:not([class*='text-'])]:text-sidebar-accent-fg",
						isDisabled && "cms:opacity-50",
						className,
					),
			)}
			{...props}
		>
			{(values) => (
				<>{typeof children === "function" ? children({ ...values, isCollapsed }) : children}</>
			)}
		</Link>
	);
	const tooltipProps = typeof tooltip === "string" ? { children: tooltip } : tooltip;

	return (
		<Tooltip delay={0}>
			{link}
			<TooltipContent
				className="cms:**:data-[slot=sidebar-label-mask]:hidden cms:**:[svg]:hidden"
				inverse
				placement="right"
				arrow
				hidden={!isCollapsed || isMobile || tooltip == null || tooltip === ""}
				{...tooltipProps}
			/>
		</Tooltip>
	);
};

function SidebarBadge({ className, ...props }: React.ComponentProps<"span">): ReactNode {
	const { state, isMobile } = useSidebar();

	if (state === "collapsed" && !isMobile) {
		return (
			<span
				aria-hidden
				data-slot="sidebar-badge"
				className="cms:absolute cms:inset-e-1 cms:inset-bs-1 cms:rounded-full cms:bg-primary cms:block-1.5 cms:inline-1.5"
			/>
		);
	}

	return (
		<span
			data-slot="sidebar-badge"
			className={twMerge(
				"cms:absolute cms:inset-y-1/2 cms:inset-e-1.5 cms:-translate-y-1/2 cms:rounded-full cms:bg-fg/5 cms:px-2 cms:text-[10px]/5.5 cms:inset-ring-1 cms:inset-ring-sidebar-border cms:block-5.5 cms:inline-auto cms:group-hover/sidebar-item:inset-ring-muted-fg/30 cms:group-current:inset-ring-transparent",
				className,
			)}
			{...props}
		/>
	);
}

interface SidebarLinkProps extends LinkProps {
	ref?: React.RefObject<HTMLAnchorElement>;
}

const SidebarLink = ({ className, ref, ...props }: SidebarLinkProps): ReactNode => (
	<Link
		ref={ref}
		className={cx(
			"cms:col-span-full cms:shrink-0 cms:items-center cms:p-2 cms:min-inline-0 cms:focus:outline-hidden",
			"cms:grid cms:grid-cols-[auto_1fr_1.5rem_0.5rem_auto] cms:supports-[grid-template-columns:subgrid]:grid-cols-subgrid",
			className,
		)}
		{...props}
	/>
);

const SidebarInset = ({ className, ref, ...props }: React.ComponentProps<"main">): ReactNode => (
	<main
		data-slot="sidebar-inset"
		ref={ref}
		className={twMerge(
			"cms:relative cms:flex cms:flex-1 cms:flex-col cms:bg-bg cms:inline-full cms:lg:min-inline-0",
			"cms:md:group-has-data-[intent=inset]/sidebar-root:border cms:group-has-data-[intent=inset]/sidebar-root:border-sidebar-border cms:group-has-data-[intent=inset]/sidebar-root:bg-muted",
			"cms:md:group-has-data-[intent=inset]/sidebar-root:m-2",
			"cms:md:group-has-data-[side=left]:group-has-data-[intent=inset]/sidebar-root:ms-0",
			"cms:md:group-has-data-[side=right]:group-has-data-[intent=inset]/sidebar-root:me-0",
			"cms:md:group-has-data-[intent=inset]/sidebar-root:rounded-2xl",
			"cms:md:group-has-data-[intent=inset]/sidebar-root:peer-data-[state=collapsed]:ms-2",
			className,
		)}
		{...props}
	/>
);

type SidebarDisclosureGroupProps = DisclosureGroupProps;
const SidebarDisclosureGroup = ({
	allowsMultipleExpanded = true,
	className,
	...props
}: SidebarDisclosureGroupProps): ReactNode => (
	<DisclosureGroup
		data-slot="sidebar-disclosure-group"
		allowsMultipleExpanded={allowsMultipleExpanded}
		className={cx(
			"cms:col-span-full cms:flex cms:flex-col cms:gap-y-0.5 cms:min-inline-0 cms:in-data-[state=collapsed]:gap-y-1.5",
			className,
		)}
		{...props}
	/>
);

interface SidebarDisclosureProps extends DisclosureProps {
	ref?: React.Ref<HTMLDivElement>;
}

const SidebarDisclosure = ({ className, ref, ...props }: SidebarDisclosureProps): ReactNode => {
	const { state } = useSidebar();
	return (
		<Disclosure
			ref={ref}
			data-slot="sidebar-disclosure"
			className={cx(
				"cms:col-span-full cms:min-inline-0",
				state === "collapsed" ? "cms:px-2" : "cms:px-4",
				className,
			)}
			{...props}
		/>
	);
};

interface SidebarDisclosureTriggerProps extends ButtonProps {
	ref?: React.Ref<HTMLButtonElement>;
}

const SidebarDisclosureTrigger = ({
	className,
	ref,
	...props
}: SidebarDisclosureTriggerProps): ReactNode => {
	const { state } = useSidebar();
	return (
		<Heading level={3}>
			<ButtonPrimitive
				ref={ref}
				slot="trigger"
				className={composeRenderProps(
					className,
					(className, { isPressed, isFocusVisible, isHovered, isDisabled }) =>
						twMerge(
							"cms:flex cms:items-center cms:rounded-lg cms:text-start cms:text-base/6 cms:font-medium cms:text-sidebar-fg cms:inline-full cms:min-inline-0",
							"cms:group/sidebar-disclosure-trigger cms:relative cms:col-span-full cms:overflow-hidden cms:focus-visible:outline-hidden",
							"cms:**:[svg]:shrink-0 cms:**:[svg]:text-muted-fg cms:**:[svg]:block-5 cms:**:[svg]:inline-5 cms:sm:**:[svg]:block-4 cms:sm:**:[svg]:inline-4",
							"cms:**:last:[svg]:block-5 cms:**:last:[svg]:inline-5 cms:sm:**:last:[svg]:block-4 cms:sm:**:last:[svg]:inline-4",
							"cms:**:data-[slot=avatar]:block-6 cms:**:data-[slot=avatar]:inline-6 cms:sm:**:data-[slot=avatar]:block-5 cms:sm:**:data-[slot=avatar]:inline-5",
							"cms:col-span-full cms:gap-3 cms:p-2 cms:**:last:[svg]:ms-auto cms:**:data-[slot=chevron]:text-muted-fg cms:sm:gap-2 cms:sm:text-sm/5",

							isFocusVisible && "cms:inset-ring cms:inset-ring-ring/70",
							(isPressed || isHovered) &&
								"cms:bg-sidebar-accent cms:text-sidebar-accent-fg cms:**:last:[svg]:text-sidebar-accent-fg cms:**:data-[slot=chevron]:text-sidebar-accent-fg cms:**:[svg]:text-sidebar-accent-fg",
							isDisabled && "cms:opacity-50",
							className,
						),
				)}
				{...props}
			>
				{(values) => (
					<>
						{typeof props.children === "function" ? props.children(values) : props.children}
						{state !== "collapsed" && (
							<ChevronDownIcon
								data-slot="chevron"
								className="cms:z-10 cms:ms-auto cms:transition-transform cms:duration-200 cms:block-3.5 cms:inline-3.5 cms:group-aria-expanded/sidebar-disclosure-trigger:rotate-180"
							/>
						)}
					</>
				)}
			</ButtonPrimitive>
		</Heading>
	);
};

const SidebarDisclosurePanel = ({ className, ...props }: DisclosurePanelProps): ReactNode => (
	<DisclosurePanel
		data-slot="sidebar-disclosure-panel"
		className={cx(
			"cms:overflow-clip cms:transition-[height] cms:duration-200 cms:block-(--disclosure-panel-height)",
			className,
		)}
		{...props}
	>
		<div
			data-slot="sidebar-disclosure-panel-content"
			className="cms:col-span-full cms:grid cms:grid-cols-[auto_1fr] cms:gap-y-0.5 cms:in-data-[state=collapsed]:gap-y-1.5"
		>
			{props.children}
		</div>
	</DisclosurePanel>
);

const SidebarSeparator = ({ className, ...props }: SidebarSeparatorProps): ReactNode => (
	<Separator
		data-slot="sidebar-separator"
		orientation="horizontal"
		className={twMerge(
			"cms:mx-auto cms:border-0 cms:bg-sidebar-border cms:block-px cms:inline-[calc(var(--sidebar-width)-(--spacing(10)))] cms:forced-colors:bg-[ButtonBorder]",
			className,
		)}
		{...props}
	/>
);

const SidebarTrigger = ({
	onPress,
	className,
	children,
	...props
}: React.ComponentProps<typeof Button>): ReactNode => {
	const { toggleSidebar } = useSidebar();
	return (
		<Button
			aria-label={props["aria-label"] ?? "Toggle Sidebar"}
			data-slot="sidebar-trigger"
			intent={props.intent ?? "plain"}
			size={props.size ?? "sq-sm"}
			className={cx("cms:shrink-0", className)}
			onPress={(event) => {
				onPress?.(event);
				toggleSidebar();
			}}
			{...props}
		>
			{children ?? (
				<>
					<svg
						className="cms:block-4 cms:inline-4"
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 16 16"
						width={16}
						height={16}
						fill="currentcolor"
					>
						<path d="M13.25 2.5c.69 0 1.25.56 1.25 1.25v8.5c0 .69-.56 1.25-1.25 1.25H7.5V15h5.75A2.75 2.75 0 0 0 16 12.25v-8.5A2.75 2.75 0 0 0 13.25 1H7.5v1.5zM5.75 1a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-3A2.75 2.75 0 0 1 0 12.25v-8.5A2.75 2.75 0 0 1 2.75 1z" />
					</svg>
					<span className="cms:sr-only">Toggle Sidebar</span>
				</>
			)}
		</Button>
	);
};

const SidebarRail = ({ className, ref, ...props }: React.ComponentProps<"button">): ReactNode => {
	const { toggleSidebar } = useSidebar();

	return (
		props.children ?? (
			<button
				ref={ref}
				data-slot="sidebar-rail"
				aria-label="Toggle Sidebar"
				title="Toggle Sidebar"
				tabIndex={-1}
				onClick={toggleSidebar}
				className={twMerge(
					"cms:absolute cms:inset-y-0 cms:z-20 cms:hidden cms:-translate-x-1/2 cms:outline-hidden cms:transition-all cms:ease-linear cms:inline-4 cms:after:absolute cms:after:inset-y-0 cms:after:inset-s-1/2 cms:after:inline-0.5 cms:hover:after:bg-transparent cms:sm:flex cms:group-data-[side=left]:-inset-e-4 cms:group-data-[side=right]:inset-s-0",
					"cms:in-data-[side=left]:cursor-w-resize cms:in-data-[side=right]:cursor-e-resize",
					"cms:[[data-side=left][data-state=collapsed]_&]:cursor-e-resize cms:[[data-side=right][data-state=collapsed]_&]:cursor-w-resize",
					"cms:group-data-[collapsible=hidden]:translate-x-0 cms:group-data-[collapsible=hidden]:after:inset-s-full cms:group-data-[collapsible=hidden]:hover:bg-sidebar-accent",
					"cms:[[data-side=left][data-collapsible=hidden]_&]:-inset-e-2 cms:[[data-side=right][data-collapsible=hidden]_&]:-inset-s-2",
					className,
				)}
				{...props}
			/>
		)
	);
};

function SidebarLabel({ className, ref, ...props }: React.ComponentProps<"span">): ReactNode {
	const { state, isMobile } = useSidebar();
	const collapsed = state === "collapsed" && !isMobile;
	if (!collapsed) {
		return (
			<span
				data-slot="sidebar-label"
				tabIndex={-1}
				ref={ref}
				className={twMerge("cms:col-start-2 cms:truncate cms:pe-6 cms:outline-hidden", className)}
				{...props}
			/>
		);
	}
	return null;
}

interface SidebarNavProps extends React.ComponentProps<"nav"> {
	isSticky?: boolean;
}

const SidebarNav = ({ isSticky = false, className, ...props }: SidebarNavProps): ReactNode => (
	<nav
		data-slot="sidebar-nav"
		className={twMerge(
			"cms:isolate cms:flex cms:items-center cms:justify-between cms:gap-x-2 cms:px-(--container-padding,--spacing(4)) cms:py-2.5 cms:text-navbar-fg cms:sm:justify-start cms:sm:px-(--gutter,--spacing(4)) cms:md:inline-full",
			isSticky &&
				"cms:static cms:inset-bs-0 cms:z-40 cms:group-has-data-[intent=default]/sidebar-root:sticky",
			className,
		)}
		{...props}
	/>
);

interface SidebarMenuTriggerProps extends ButtonProps {
	alwaysVisible?: boolean;
}
const SidebarMenuTrigger = ({
	alwaysVisible = false,
	className,
	...props
}: SidebarMenuTriggerProps): ReactNode => (
	<ButtonPrimitive
		className={cx(
			!alwaysVisible &&
				"cms:text-muted-fg cms:opacity-0 cms:hover:text-fg cms:pressed:text-fg cms:pressed:opacity-100",
			"cms:absolute cms:inset-e-0 cms:flex cms:items-center cms:justify-end cms:pe-2.5 cms:outline-hidden cms:block-full cms:inline-[calc(var(--sidebar-width)-90%)]",
			"cms:sm:[&_svg:not([class*='size-'])]:block-4 cms:sm:[&_svg:not([class*='size-'])]:inline-4 cms:pressed:[&_svg:not([class*='text-'])]:text-fg cms:**:[svg]:shrink-0 cms:[&_svg:not([class*='size-'])]:block-5 cms:[&_svg:not([class*='size-'])]:inline-5",
			"group/sidebar-item:pressed:opacity-100 cms:group-hover/sidebar-item:opacity-100 cms:group-focus-visible/sidebar-item:opacity-100",
			"group/tree-item:pressed:opacity-100 cms:group-hover/tree-item:opacity-100 cms:group-focus-visible/tree-item:opacity-100",
			className,
		)}
		{...props}
	/>
);

interface SidebarTreeProps<T extends object> extends NavigationTreeProps<T> {}
function SidebarTree<T extends object>({ className, ...props }: SidebarTreeProps<T>): ReactNode {
	return (
		<NavigationTree
			className={cx(
				"cms:col-span-full cms:flex cms:cursor-default cms:flex-col cms:gap-y-0.5 cms:p-4 cms:outline-hidden cms:forced-color-adjust-none cms:inline-full cms:min-inline-0 cms:in-data-[state=collapsed]:p-2",
				className,
			)}
			{...props}
		/>
	);
}

function SidebarTreeItem<T extends object>({
	className,
	...props
}: NavigationTreeItemProps<T>): ReactNode {
	return (
		<NavigationTreeItem
			className={cx(
				"cms:shrink-0 cms:cursor-default cms:outline-hidden cms:select-none cms:min-inline-0",
				"href" in props && "cms:cursor-pointer",
				className,
			)}
			{...props}
		/>
	);
}

interface SidebarTreeContentProps extends NavigationTreeItemContentProps {
	className?: string;
	isCurrent?: boolean;
}

function SidebarTreeContent({
	className,
	isCurrent,
	children,
}: SidebarTreeContentProps): ReactNode {
	return (
		<NavigationTreeItemContent>
			{(values) => (
				<div
					data-slot="sidebar-item-content"
					className="cms:relative cms:flex cms:items-center cms:inline-full cms:min-inline-0"
				>
					<div
						aria-hidden
						className="cms:shrink-0"
						style={{
							width: `calc((var(--tree-item-level) - 1) * 1.25rem)`,
						}}
					/>
					<div
						className={twMerge(
							"cms:group/tree-item cms:flex cms:flex-1 cms:items-center cms:gap-x-2 cms:rounded-lg cms:p-2 cms:text-base/6 cms:font-medium cms:text-sidebar-fg cms:min-inline-0 cms:sm:text-sm/5",
							"cms:sm:[&_svg:not([class*='size-'])]:block-4 cms:sm:[&_svg:not([class*='size-'])]:inline-4 cms:**:[svg]:-mx-0.5 cms:**:[svg]:shrink-0 cms:[&_svg:not([class*='size-'])]:block-5 cms:[&_svg:not([class*='size-'])]:inline-5 cms:[&_svg:not([class*='text-'])]:text-muted-fg",
							"cms:hover:bg-sidebar-accent cms:hover:text-sidebar-accent-fg cms:hover:[&_svg:not([class*='text-'])]:text-sidebar-accent-fg",
							"cms:[--sidebar-current-bg:var(--cms-color-sidebar-primary)] cms:[--sidebar-current-fg:var(--cms-color-sidebar-primary-fg)]",
							values.isFocusVisible && "cms:inset-ring cms:inset-ring-sidebar-ring",
							values.isPressed &&
								"cms:bg-sidebar-accent cms:text-sidebar-accent-fg cms:[&_svg:not([class*='text-'])]:text-sidebar-accent-fg",
							(values.isCurrent || isCurrent === true) &&
								"cms:font-medium cms:text-(--sidebar-current-fg) cms:hover:bg-(--sidebar-current-bg) cms:hover:text-(--sidebar-current-fg) cms:hover:[&_svg:not([class*='text-'])]:text-(--sidebar-current-fg) cms:[&_[class~='cms:text-muted-fg']]:text-fg/80 cms:[&_svg:not([class*='text-'])]:text-(--sidebar-current-fg)",
							values.isCurrentAncestor &&
								"cms:text-sidebar-accent-fg cms:[&_svg:not([class*='text-'])]:text-sidebar-accent-fg",
							values.isDisabled && "cms:opacity-50",
							className,
						)}
					>
						{values.hasChildItems && (
							<TreeIndicator
								values={{
									isDisabled: values.isDisabled,
									isExpanded: values.isExpanded,
								}}
							/>
						)}
						{typeof children === "function" ? children(values) : children}
					</div>
				</div>
			)}
		</NavigationTreeItemContent>
	);
}

interface SidebarTreeLinkProps extends Omit<LinkProps, "href"> {}

function SidebarTreeLink({ className, ...props }: SidebarTreeLinkProps): ReactNode {
	return (
		<Link
			data-slot="sidebar-tree-link"
			className={cx(
				"cms:flex cms:flex-1 cms:items-center cms:gap-x-2 cms:outline-hidden cms:min-inline-0 cms:focus-visible:outline-hidden",
				className,
			)}
			{...props}
		/>
	);
}

function SidebarTreeLabel({ className, ...props }: React.ComponentProps<"span">): ReactNode {
	const { state, isMobile } = useSidebar();

	if (state === "collapsed" && !isMobile) {
		return null;
	}

	return (
		<span
			data-slot="sidebar-label"
			className={twMerge("cms:col-start-2 cms:truncate cms:pe-6 cms:outline-hidden", className)}
			{...props}
		/>
	);
}

export type {
	SidebarDisclosureGroupProps,
	SidebarDisclosureProps,
	SidebarDisclosureTriggerProps,
	SidebarItemProps,
	SidebarLinkProps,
	SidebarNavProps,
	SidebarProps,
	SidebarProviderProps,
	SidebarSectionProps,
	SidebarSeparatorProps,
};

export {
	Sidebar,
	SidebarContent,
	SidebarDisclosure,
	SidebarDisclosureGroup,
	SidebarDisclosurePanel,
	SidebarDisclosureTrigger,
	SidebarFooter,
	SidebarHeader,
	SidebarInset,
	SidebarBadge,
	SidebarItem,
	SidebarLabel,
	SidebarLink,
	SidebarMenuTrigger,
	SidebarNav,
	SidebarProvider,
	SidebarRail,
	SidebarSection,
	SidebarSectionGroup,
	SidebarSeparator,
	SidebarTree,
	SidebarTreeContent,
	SidebarTreeItem,
	SidebarTreeLabel,
	SidebarTreeLink,
	SidebarTrigger,
	useSidebar,
};
