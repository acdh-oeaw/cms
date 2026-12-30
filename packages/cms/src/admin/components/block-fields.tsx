"use client";

import type { ReactNode } from "react";

import { getBlockField } from "../../editor/block-form.ts";
import { type Path, getIn, toDotPath } from "../../editor/form.ts";
import { useBlockForm } from "../../react/use-block-form.ts";
import { FieldControl, FieldsControl } from "./field-control.tsx";

/** For editors of custom blocks: the default form, with all fields of the block. */
export function BlockFields(): ReactNode {
	const { block, update, value } = useBlockForm();

	return (
		<FieldsControl
			fields={block.fields}
			path={[]}
			value={value}
			onChange={(next) => {
				update(() => next as typeof value);
			}}
		/>
	);
}

export interface BlockFieldProps {
	/** In the block, e.g. `["image"]`, or `["items", 0]` for an item of an array, with all of its fields. */
	path: Path;
}

/**
 * For editors of custom blocks: the default control for one field, with its label, and issues. Some controls have state
 * of their own, e.g. for rich text, so set a `key` when the same place shows another item of an array.
 */
export function BlockField(props: BlockFieldProps): ReactNode {
	const { path } = props;
	const { block, setValue, value } = useBlockForm();
	const field = getBlockField(block, value, path);

	if (field == null) {
		throw new Error(`The block "${block.label}" has no field "${toDotPath(path)}".`);
	}

	return (
		<FieldControl
			field={field}
			path={path}
			value={getIn(value, path)}
			onChange={(next) => {
				setValue(path, next);
			}}
		/>
	);
}
