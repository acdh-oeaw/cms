import { Component, type ComponentType, type ReactNode, createContext, use, useMemo } from "react";

import { createBlockForm } from "../../editor/block-form.ts";
import type { IssuesByPath } from "../../editor/form.ts";
import { BlockFormContext } from "../../react/use-block-form.ts";
import type { Block } from "../../schema/fields.ts";
import { mediaCollectionName } from "../../shared/media-collection.ts";
import { BlockFields } from "./block-fields.tsx";
import { FormContext } from "./field-control.tsx";

/** Components which replace the form of custom blocks, by the name of the block. They use `useBlockForm()`. */
export type BlockEditors = Readonly<Record<string, ComponentType>>;

export const BlockEditorsContext = createContext<BlockEditors>({});

/** A mistake in a component of the app must not take the whole editor down, with unsaved changes. */
class BlockEditorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
	override state = { hasError: false };

	static getDerivedStateFromError(): { hasError: boolean } {
		return { hasError: true };
	}

	override render(): ReactNode {
		return this.state.hasError ? <BlockFields /> : this.props.children;
	}
}

/** The form of a custom block: the component of the app, if there is one, or all fields. */
export function BlockEditor(props: {
	name: string;
	block: Block;
	value: unknown;
	getLatestValue: () => unknown;
	onChange: (value: unknown) => void;
	issues: IssuesByPath;
}): ReactNode {
	const { name, block, value, getLatestValue, onChange, issues } = props;
	const context = use(FormContext);
	const editors = use(BlockEditorsContext);
	const CustomEditor = Object.hasOwn(editors, name) ? editors[name] : undefined;

	const { showIssues, referenceOptions } = context;
	const formContext = useMemo(() => ({ ...context, issues }), [context, issues]);
	const form = createBlockForm({
		block,
		value,
		getLatestValue,
		onChange,
		issues,
		showIssues,
		media: referenceOptions[mediaCollectionName] ?? [],
	});

	return (
		<FormContext value={formContext}>
			<BlockFormContext value={form}>
				{CustomEditor != null ? (
					<BlockEditorBoundary>
						<CustomEditor />
					</BlockEditorBoundary>
				) : (
					<BlockFields />
				)}
			</BlockFormContext>
		</FormContext>
	);
}
