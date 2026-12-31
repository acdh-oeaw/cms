"use client";

import { Plus } from "lucide-react";
import { type ReactNode, use, useMemo } from "react";

import { getBlockField, isTranslatedField } from "../../editor/block-form.ts";
import { type Path, getIn, toDotPath } from "../../editor/form.ts";
import { getTextLanguage } from "../../editor/language.ts";
import { useBlockForm } from "../../react/use-block-form.ts";
import { getMissingSectionTranslationMessage } from "../shared/messages.ts";
import { FieldControl, FormContext, TranslatedFieldControl } from "./field-control.tsx";
import { TextLanguageContext } from "./text-language-context.ts";
import { Button } from "./ui/button.tsx";
import { Text } from "./ui/text.tsx";

export interface BlockFieldProps {
	/** In the value of the block, e.g. `["image"]`, or `["items", 0]` for an item of an array, with all of its fields. */
	path: Path;
}

/**
 * For editors of custom blocks: the default control for one field, with its label, and issues. Some controls have state
 * of their own, e.g. for rich text, so set a `key` when the same place shows another item of an array.
 */
export function BlockField(props: BlockFieldProps): ReactNode {
	const { path } = props;
	const { block, getFieldPath, locale, setValue, value } = useBlockForm();
	const { translation } = use(FormContext);
	const parentLanguage = use(TextLanguageContext);
	const isTranslated = isTranslatedField(block, path);
	const options = isTranslated && locale != null ? translation?.locales[locale] : undefined;
	/** Keeps its identity, so that not every field renders again on every keystroke. */
	const language = useMemo(
		() => (locale != null && options != null ? getTextLanguage(locale, options) : parentLanguage),
		[locale, options, parentLanguage],
	);
	const field = getBlockField(block, value, path);

	if (field == null) {
		throw new Error(`The block "${block.label}" has no field "${toDotPath(path)}".`);
	}

	const controlProps = {
		field,
		path: getFieldPath(path),
		value: getIn(value, path),
		onChange(next: unknown) {
			setValue(path, next);
		},
	};

	return isTranslated && path.length === 1 ? (
		<TranslatedFieldControl {...controlProps} />
	) : (
		<TextLanguageContext value={language}>
			<FieldControl {...controlProps} />
		</TextLanguageContext>
	);
}

/** For editors of custom blocks: the default form, with all fields of the block. */
export function BlockFields(): ReactNode {
	const { addTranslation, block, isTranslationMissing, locale } = useBlockForm();
	const { translation } = use(FormContext);

	const translatedNames =
		locale != null && !isTranslationMissing ? Object.keys(block.translatedFields ?? {}) : [];

	return (
		<div className="cms:flex cms:flex-col cms:gap-6">
			{isTranslationMissing && translation != null && (
				<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2">
					<Text>
						{getMissingSectionTranslationMessage(
							translation.locales[locale!]!.label,
							translation.entryLocales.includes(locale!),
						)}
					</Text>
					{translation.entryLocales.includes(locale!) && (
						<Button intent="outline" size="sm" onPress={addTranslation}>
							<Plus aria-hidden={true} />
							Add translation
						</Button>
					)}
				</div>
			)}
			{[...translatedNames, ...Object.keys(block.fields)].map((name) => (
				<BlockField key={name} path={[name]} />
			))}
		</div>
	);
}
