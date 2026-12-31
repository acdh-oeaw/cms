import type { ReactNode } from "react";

import { Description, Label } from "./ui/field.tsx";

export function OptionalMark(): ReactNode {
	return <span className="cms:font-normal cms:text-muted-fg"> (optional)</span>;
}

/**
 * A field's label - marking optional rather than required fields, since most are required - and description.
 *
 * Inside a react aria field, the label and description are associated with its input. Custom widgets, e.g. the rich
 * text editor, render the label as a `span` instead, and reference it by `labelId`.
 */
export function FieldLabel(props: {
	label: string;
	description?: string;
	isOptional?: boolean;
	labelId?: string;
	descriptionId?: string;
	elementType?: "label" | "span";
}): ReactNode {
	const {
		label,
		description,
		isOptional = false,
		labelId,
		descriptionId,
		elementType = "label",
	} = props;

	return (
		<>
			<Label id={labelId} elementType={elementType} className="cms:font-medium">
				{label}
				{isOptional && <OptionalMark />}
			</Label>
			{description != null && <Description id={descriptionId}>{description}</Description>}
		</>
	);
}
