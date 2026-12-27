import { type ComponentType, type ReactNode, memo, use } from "react";

import { FormContext } from "./field-control.tsx";
import { getTextLanguage } from "../../editor/language.ts";
import { RichText } from "../../components/rich-text.tsx";
import type { LocaleOptions } from "../../schema/config.ts";
import {
	type ArrayField,
	type BlocksField,
	type Field,
	type Fields,
	type MultiSelectField,
	type ObjectField,
	type ReferenceField,
	type SelectField,
	translationsKey,
} from "../../schema/fields.ts";
import {
	type RichTextDocument,
	type RichTextField,
	type RichTextNode,
	getCustomNodes,
	isTextNode,
} from "../../schema/rich-text.ts";

function toRecord(value: unknown): Record<string, unknown> {
	return value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** Links would leave the form, and those to entries have no url here, so they are only underlined. */
export function removeLinks(nodes: ReadonlyArray<RichTextNode>): Array<RichTextNode> {
	return nodes.map((node) => {
		if (isTextNode(node)) {
			return node.marks != null
				? {
						...node,
						marks: node.marks.map((mark) => (mark.type === "link" ? { type: "underline" } : mark)),
					}
				: node;
		}

		return node.content != null ? { ...node, content: removeLinks(node.content) } : node;
	});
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
	const data = toRecord(value);
	const entries = Object.entries(fields).filter(
		([name]) => data[name] != null && data[name] !== "",
	);

	if (isInline) {
		return entries.map(([name, field], index) => (
			<span key={name}>
				{index > 0 && " · "}
				<Value field={field} value={data[name]} />
			</span>
		));
	}

	return (
		<dl className="cms:flex cms:flex-col cms:gap-2">
			{entries.map(([name, field]) =>
				name === translationsKey && field.kind === "object" ? (
					<TranslationsValue key={name} field={field as ObjectField} value={data[name]} />
				) : (
					<div key={name}>
						<dt lang="en-GB" className="cms:text-xs/5 cms:text-muted-fg">
							{field.label}
						</dt>
						<dd>
							<Value field={field} value={data[name]} />
						</dd>
					</div>
				),
			)}
		</dl>
	);
}

/** Of a section, by language. */
function TranslationsValue(props: { field: ObjectField; value: unknown }): ReactNode {
	const { field, value } = props;
	const { translation } = use(FormContext);
	const translations = toRecord(value);

	return Object.entries(field.fields)
		.filter(([locale]) => translations[locale] != null)
		.map(([locale, item]) => {
			const options = translation?.locales[locale];

			return (
				<div key={locale}>
					<dt lang="en-GB" className="cms:text-xs/5 cms:text-muted-fg">
						{options?.label ?? locale}
					</dt>
					<dd {...(options != null ? getTextLanguage(locale, options) : undefined)}>
						<Value field={item} value={translations[locale]} />
					</dd>
				</div>
			);
		});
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

		case "image":
		case "reference": {
			const options = referenceOptions[(field as ReferenceField).collection];

			return options?.find(({ id }) => id === value)?.label ?? String(value);
		}

		case "select": {
			const { options } = field as SelectField;

			return options.find((option) => option.value === value)?.label ?? String(value);
		}

		case "multiSelect": {
			return (field as MultiSelectField).options
				.filter((option) => (value as Array<string>).includes(option.value))
				.map((option) => option.label)
				.join(", ");
		}

		case "boolean": {
			return value === true ? "Yes" : "No";
		}

		default: {
			return <span className="cms:break-words cms:whitespace-pre-line">{String(value)}</span>;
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
