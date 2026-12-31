import { AlertCircle, ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";

import { type Path, toDotPath } from "../../editor/form.ts";
import {
	getInitiallyCollapsed,
	isAllCollapsed,
	toggleAllCollapsed,
	toggleCollapsed,
} from "../../editor/items.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";

/** Items by key, so that whether they are collapsed moves along with them. New items start expanded. */
export function useCollapsedItems(keys: ReadonlyArray<string>): {
	isCollapsed: (key: string) => boolean;
	toggle: (key: string) => void;
	isAllCollapsed: boolean;
	toggleAll: () => void;
} {
	const [collapsed, setCollapsed] = useState(() => getInitiallyCollapsed(keys));

	return {
		isCollapsed(key) {
			return collapsed.has(key);
		},
		toggle(key) {
			setCollapsed(toggleCollapsed(collapsed, key));
		},
		isAllCollapsed: isAllCollapsed(collapsed, keys),
		toggleAll() {
			setCollapsed(toggleAllCollapsed(collapsed, keys));
		},
	};
}

/** The header of an item, which shows or hides its content, with the id `contentId`. */
export function CollapseButton(props: {
	label: string;
	summary: string | undefined;
	isCollapsed: boolean;
	/** The errors in the content are hidden with it, so they are summarised here instead. */
	hasErrors: boolean;
	contentId: string;
	/** Of the item, to expand it for a field in it, see `focusField()`. */
	path?: Path;
	onToggle: () => void;
}): ReactNode {
	const { label, summary, isCollapsed, hasErrors, contentId, path, onToggle } = props;

	return (
		<>
			<Button
				intent="plain"
				size="sm"
				aria-expanded={!isCollapsed}
				aria-controls={contentId}
				data-expands={path != null ? toDotPath(path) : undefined}
				onPress={onToggle}
				className="cms:flex-[1_1_9rem] cms:justify-start cms:min-inline-0"
			>
				<ChevronDown
					aria-hidden={true}
					className={`cms:shrink-0 cms:transition-transform cms:block-4 cms:inline-4 ${isCollapsed ? "cms:-rotate-90" : ""}`}
				/>
				<span className="cms:shrink-0">{label}</span>
				{isCollapsed && summary != null && (
					<span className="cms:truncate cms:font-normal cms:text-muted-fg cms:min-inline-0">
						{summary}
					</span>
				)}
			</Button>
			{isCollapsed && hasErrors && (
				<Badge intent="danger" className="cms:shrink-0">
					<AlertCircle aria-hidden={true} data-slot="icon" />
					Has errors
				</Badge>
			)}
		</>
	);
}

/**
 * Only rendered once it is expanded for the first time, because e.g. rich text editors are slow to create. Kept
 * afterwards, with everything in it which was expanded, or can be undone.
 */
export function CollapsibleContent(props: {
	id: string;
	isCollapsed: boolean;
	className?: string;
	/** Of the item, see `focusField()`. */
	path?: Path;
	children: ReactNode;
}): ReactNode {
	const { id, isCollapsed, className, path, children } = props;
	const [wasExpanded, setWasExpanded] = useState(!isCollapsed);

	if (!isCollapsed && !wasExpanded) {
		setWasExpanded(true);
	}

	return (
		<div
			id={id}
			hidden={isCollapsed}
			className={className}
			data-field={path != null ? toDotPath(path) : undefined}
		>
			{wasExpanded && children}
		</div>
	);
}
