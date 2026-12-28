import { AlertCircle, ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";

import type { Option } from "../../editor/options.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import type { ArrayField, Field, Fields, ImageField, ReferenceField } from "../../schema/fields.ts";
import type { RichTextField } from "../../schema/rich-text.ts";
import { extractText } from "../../shared/text.ts";

/**
 * The first text of an item, e.g. its title - to tell items apart while they are collapsed. Without any text, the title
 * of the first entry, or image, it references.
 */
export function getSummary(
	fields: Fields,
	data: Readonly<Record<string, unknown>>,
	referenceOptions: Readonly<Record<string, ReadonlyArray<Option>>>,
): string | undefined {
	const entries = Object.entries(fields);

	for (const [name, field] of entries) {
		const text = extractText({ [name]: field }, data);

		if (text !== "") {
			return text.split("\n")[0];
		}
	}

	for (const [name, field] of entries) {
		if (field.kind === "reference" || field.kind === "image") {
			const { collection } = field as ImageField | ReferenceField;
			const option = referenceOptions[collection]?.find(({ id }) => id === data[name]);

			if (option != null) {
				return option.label;
			}
		}
	}

	return undefined;
}

/**
 * Fields for text without headings, lists, or blocks, e.g. a caption, or an answer in a quiz. A page can have hundreds of
 * them, so they look like a text input, and only have a toolbar while they are used.
 */
export function isCompactField(field: RichTextField): boolean {
	return field.nodes.length === 0 && Object.keys(field.blocks).length === 0;
}

/** Whether items with these fields take up much space, because of lists, or long texts - unlike e.g. a label and a url. */
export function hasLongFields(fields: Fields): boolean {
	return Object.values(fields).some((field: Field) => {
		switch (field.kind) {
			case "blocks": {
				return true;
			}

			case "array": {
				/** Lists of e.g. references are short. */
				return ["array", "blocks", "object", "richText"].includes((field as ArrayField).item.kind);
			}

			case "richText": {
				return !isCompactField(field as RichTextField);
			}

			case "object": {
				return hasLongFields((field as unknown as { fields: Fields }).fields);
			}

			default: {
				return false;
			}
		}
	});
}

/** Items by key, so that whether they are collapsed moves along with them. New items start expanded. */
export function useCollapsedItems(keys: ReadonlyArray<string>): {
	isCollapsed: (key: string) => boolean;
	toggle: (key: string) => void;
	isAllCollapsed: boolean;
	toggleAll: () => void;
} {
	/** A list starts as an overview, unless there is nothing to choose from. */
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
		() => new Set(keys.length > 1 ? keys : []),
	);
	const isAllCollapsed = keys.every((key) => collapsed.has(key));

	return {
		isCollapsed(key) {
			return collapsed.has(key);
		},
		toggle(key) {
			const next = new Set(collapsed);

			if (!next.delete(key)) {
				next.add(key);
			}

			setCollapsed(next);
		},
		isAllCollapsed,
		toggleAll() {
			setCollapsed(new Set(isAllCollapsed ? [] : keys));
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
	onToggle: () => void;
}): ReactNode {
	const { label, summary, isCollapsed, hasErrors, contentId, onToggle } = props;

	return (
		<>
			<Button
				intent="plain"
				size="sm"
				aria-expanded={!isCollapsed}
				aria-controls={contentId}
				onPress={onToggle}
				className="cms:flex-1 cms:justify-start cms:min-inline-0"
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
	children: ReactNode;
}): ReactNode {
	const { id, isCollapsed, className, children } = props;
	const [wasExpanded, setWasExpanded] = useState(!isCollapsed);

	if (!isCollapsed && !wasExpanded) {
		setWasExpanded(true);
	}

	return (
		<div id={id} hidden={isCollapsed} className={className}>
			{wasExpanded && children}
		</div>
	);
}
