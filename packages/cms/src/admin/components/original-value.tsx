import { type ComponentType, type ReactNode, memo, use } from "react";

import { FormContext } from "./field-control.tsx";
import { getTextLanguage } from "../../editor/language.ts";
import { getFieldValues, getValueText, removeLinks } from "../../editor/values.ts";
import { RichText } from "../../components/rich-text.tsx";
import type { LocaleOptions } from "../../schema/config.ts";
import {
	type ArrayField,
	type BlocksField,
	type Field,
	type Fields,
	type ObjectField,
} from "../../schema/fields.ts";
import {
	type RichTextDocument,
	type RichTextField,
	getCustomNodes,
} from "../../schema/rich-text.ts";

function toRecord(value: unknown): Record<string, unknown> {
	return value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function RichTextValue(props: { field: RichTextField; value: RichTextDocument }): ReactNode {
	const { field, value } = props;

	const blocks = Object.fromEntries(
		Object.entries(getCustomNodes(field)).map(
			([type, block]): [string, ComponentType<Record<string, unknown>>] => {
				const isInline = Object.hasOwn(field.inlineBlocks, type);

				return [
					type,
					function BlockValue(attrs) {
						return isInline ? (
							<span className="not-prose cms:rounded-md cms:border cms:border-border cms:px-1">
								<FieldsValue fields={block.fields} value={attrs} isInline={true} />
							</span>
						) : (
							<div className="not-prose cms:my-4 cms:rounded-lg cms:border cms:border-border cms:p-3">
								<FieldsValue fields={block.fields} value={attrs} />
							</div>
						);
					},
				];
			},
		),
	);

	return (
		<div className="cms:prose cms:max-w-none cms:text-sm/6">
			<RichText value={removeLinks(value.content)} blocks={blocks} />
		</div>
	);
}

function FieldsValue(props: { fields: Fields; value: unknown; isInline?: boolean }): ReactNode {
	const { fields, value, isInline = false } = props;
	const { translation } = use(FormContext);
	const values = getFieldValues(fields, value);

	if (isInline) {
		return values.map(({ name, field, value }, index) => (
			<span key={name}>
				{index > 0 && " · "}
				<Value field={field} value={value} />
			</span>
		));
	}

	return (
		<dl className="cms:flex cms:flex-col cms:gap-2">
			{values.map(({ name, field, value, locale }) => {
				const options = locale != null ? translation?.locales[locale] : undefined;

				return (
					<div key={name}>
						<dt lang="en-GB" className="cms:text-xs/5 cms:text-muted-fg">
							{locale != null ? (options?.label ?? locale) : field.label}
						</dt>
						<dd {...(options != null ? getTextLanguage(locale!, options) : undefined)}>
							<Value field={field} value={value} />
						</dd>
					</div>
				);
			})}
		</dl>
	);
}

export function Value(props: { field: Field; value: unknown }): ReactNode {
	const { field, value } = props;
	const { referenceOptions } = use(FormContext);

	switch (field.kind) {
		case "richText": {
			return Array.isArray(toRecord(value).content) ? (
				<RichTextValue field={field as RichTextField} value={value as RichTextDocument} />
			) : null;
		}

		case "object": {
			return <FieldsValue fields={(field as ObjectField).fields} value={value} />;
		}

		case "array": {
			return (
				<ol className="cms:flex cms:list-decimal cms:flex-col cms:gap-2 cms:ps-5">
					{(Array.isArray(value) ? (value as Array<unknown>) : []).map((item, index) => (
						// oxlint-disable-next-line react/no-array-index-key
						<li key={index}>
							<Value field={(field as ArrayField).item} value={item} />
						</li>
					))}
				</ol>
			);
		}

		case "blocks": {
			const { blocks } = field as BlocksField;

			return (
				<ol className="cms:flex cms:list-decimal cms:flex-col cms:gap-3 cms:ps-5">
					{(Array.isArray(value) ? (value as Array<unknown>) : []).map((item, index) => {
						const { type, data } = toRecord(item);
						const block = blocks[String(type)];

						return (
							// oxlint-disable-next-line react/no-array-index-key
							<li key={index}>
								{block != null && <FieldsValue fields={block.storedFields} value={data} />}
							</li>
						);
					})}
				</ol>
			);
		}

		default: {
			return (
				<span className="cms:break-words cms:whitespace-pre-line">
					{getValueText(field, value, referenceOptions)}
				</span>
			);
		}
	}
}

/** The value of a field in another language, to translate from. Only renders again when it changes. */
export const OriginalValue = memo(function OriginalValue(props: {
	field: Field;
	value: unknown;
	isEmpty: boolean;
	locale: string;
	options: LocaleOptions;
}): ReactNode {
	const { field, value, isEmpty, locale, options } = props;

	return (
		<div
			role="group"
			aria-label={`${field.label} in ${options.label}`}
			className="cms:flex cms:flex-col cms:gap-2 cms:min-inline-0"
		>
			<span aria-hidden={true} className="cms:text-sm/6 cms:text-muted-fg">
				{options.label}
			</span>
			<div
				className="cms:rounded-lg cms:border cms:border-border cms:bg-muted/50 cms:px-3 cms:py-1.5 cms:text-sm/6 cms:text-fg"
				{...(isEmpty ? undefined : getTextLanguage(locale, options))}
			>
				{isEmpty ? (
					<span className="cms:text-muted-fg">Empty</span>
				) : (
					<Value field={field} value={value} />
				)}
			</div>
		</div>
	);
});
