import {
	Component,
	type ComponentType,
	type ReactNode,
	createContext,
	use,
	useLayoutEffect,
	useRef,
} from "react";

import { createBlockForm } from "../../editor/block-form.ts";
import type { Path } from "../../editor/form.ts";
import { getTextLanguage } from "../../editor/language.ts";
import { BlockFormContext, useBlockForm } from "../../react/use-block-form.ts";
import type { Block, TranslatedBlock } from "../../schema/fields.ts";
import { mediaCollectionName } from "../../shared/media-collection.ts";
import { BlockFields } from "./block-fields.tsx";
import { FormContext } from "./field-control.tsx";
import { TextLanguageContext } from "./text-language-context.ts";

/** Components of the app for a custom block, or section. All of them use `useBlockForm()`. */
export interface BlockEditorComponents {
	/** Replaces the default form. */
	form?: ComponentType;
	/**
	 * What is shown in place of the form while it is closed: in the text, for inline blocks, which is part of a button, so
	 * it must not be interactive itself, and below the header of other blocks.
	 */
	preview?: ComponentType;
}

/** By the name of the block. */
export type BlockEditors = Readonly<Record<string, BlockEditorComponents>>;

export const BlockEditorsContext = createContext<BlockEditors>({});

export function useBlockEditorComponents(name: string): BlockEditorComponents {
	const editors = use(BlockEditorsContext);

	return Object.hasOwn(editors, name) ? editors[name]! : {};
}

/** A mistake in a component of the app must not take the whole editor down, with unsaved changes. */
class BlockEditorBoundary extends Component<
	{ children: ReactNode; fallback: ReactNode; resetKey?: unknown },
	{ hasError: boolean }
> {
	override state = { hasError: false };

	static getDerivedStateFromError(): { hasError: boolean } {
		return { hasError: true };
	}

	override componentDidUpdate(previous: Readonly<{ resetKey?: unknown }>): void {
		if (this.state.hasError && previous.resetKey !== this.props.resetKey) {
			// oxlint-disable-next-line react/no-did-update-set-state
			this.setState({ hasError: false });
		}
	}

	override render(): ReactNode {
		return this.state.hasError ? this.props.fallback : this.props.children;
	}
}

/** Provides the form of a custom block, or section, to `BlockEditorForm`, and `BlockEditorPreview`. */
export function BlockFormProvider(props: {
	block: Block | TranslatedBlock;
	/** As stored. */
	data: unknown;
	/** Where `data` is in the form around the block. */
	path: Path;
	onChange: (data: unknown) => void;
	children: ReactNode;
}): ReactNode {
	const { block, data, path, onChange, children } = props;
	const { issues, showIssues, referenceOptions, translation } = use(FormContext);
	const latest = useRef({ data, onChange });

	/** Components can change the block at any time, e.g. after a request, and more than once before they render again. */
	useLayoutEffect(() => {
		latest.current = { data, onChange };
	}, [data, onChange]);

	const form = createBlockForm({
		block,
		data,
		getLatestData: () => latest.current.data,
		onChange(next) {
			latest.current.data = next;
			latest.current.onChange(next);
		},
		path,
		locale: translation?.locale,
		issues,
		showIssues,
		media: referenceOptions[mediaCollectionName] ?? [],
	});

	return <BlockFormContext value={form}>{children}</BlockFormContext>;
}

/** The component of the app, if there is one, or all fields. */
export function BlockEditorForm(props: { name: string }): ReactNode {
	const { form: Form } = useBlockEditorComponents(props.name);
	const { isTranslationMissing, locale } = useBlockForm();

	/** Created anew for each language, since e.g. rich text editors have state of their own. */
	return Form != null && !isTranslationMissing ? (
		<BlockEditorBoundary key={locale} fallback={<BlockFields />}>
			<Form />
		</BlockEditorBoundary>
	) : (
		<BlockFields key={locale} />
	);
}

/** The preview of the app, or `fallback`. */
export function BlockEditorPreview(props: { name: string; fallback?: ReactNode }): ReactNode {
	const { name, fallback = null } = props;
	const { preview: Preview } = useBlockEditorComponents(name);
	const { translation } = use(FormContext);
	const textLanguage = use(TextLanguageContext);
	const { isTranslationMissing, locale, value } = useBlockForm();

	if (Preview == null || isTranslationMissing) {
		return fallback;
	}

	const options = locale != null ? translation?.locales[locale] : undefined;
	const language =
		locale != null && options != null ? getTextLanguage(locale, options) : textLanguage;

	return (
		<BlockEditorBoundary fallback={fallback} resetKey={value}>
			<span {...language} style={{ display: "contents" }}>
				<Preview />
			</span>
		</BlockEditorBoundary>
	);
}
