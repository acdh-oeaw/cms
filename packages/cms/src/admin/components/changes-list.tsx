import { type ReactNode, use } from "react";

import { getTextLanguage } from "../../editor/language.ts";
import { diffRichText } from "../../editor/values.ts";
import type { Change } from "../../schema/changes.ts";
import { type DiffPart, diffItems, diffText } from "../../schema/diff.ts";
import type { ArrayField, BlocksField, Field } from "../../schema/fields.ts";
import { isEqual } from "../../schema/is-equal.ts";
import type { RichTextDocument } from "../../schema/rich-text.ts";
import { changeLabels, getUnchangedMessage } from "../shared/messages.ts";
import { getSectionSummary } from "../../editor/items.ts";
import { FormContext } from "./field-control.tsx";
import { Value } from "./original-value.tsx";
import { Badge } from "./ui/badge.tsx";

const intents = {
	added: "success",
	changed: "info",
	moved: "secondary",
	removed: "danger",
} as const;

const removedStyles = "cms:bg-danger-subtle cms:text-danger-subtle-fg";
const addedStyles = "cms:bg-success-subtle cms:text-success-subtle-fg";

function Removed(props: { children: ReactNode }): ReactNode {
	return (
		<del
			className={`cms:block cms:rounded-md cms:px-3 cms:py-1.5 cms:no-underline ${removedStyles}`}
		>
			<span className="cms:sr-only">Removed: </span>
			{props.children}
		</del>
	);
}

function Added(props: { children: ReactNode }): ReactNode {
	return (
		<ins className={`cms:block cms:rounded-md cms:px-3 cms:py-1.5 cms:no-underline ${addedStyles}`}>
			<span className="cms:sr-only">Added: </span>
			{props.children}
		</ins>
	);
}

/** Only shows what changed in a list, and how much is left out. */
function ItemsDiff<T>(props: {
	field: Field;
	parts: ReadonlyArray<DiffPart<T>>;
	children: (items: ReadonlyArray<T>) => ReactNode;
}): ReactNode {
	const { field, parts, children } = props;

	return (
		<div className="cms:flex cms:flex-col cms:gap-2">
			{parts.map(({ type, items }, index) => {
				switch (type) {
					case "added": {
						// oxlint-disable-next-line react/no-array-index-key
						return <Added key={index}>{children(items)}</Added>;
					}

					case "removed": {
						// oxlint-disable-next-line react/no-array-index-key
						return <Removed key={index}>{children(items)}</Removed>;
					}

					case "same": {
						return (
							// oxlint-disable-next-line react/no-array-index-key
							<p key={index} className="cms:px-3 cms:text-xs/5 cms:text-muted-fg">
								{getUnchangedMessage(field, items.length)}
							</p>
						);
					}
				}
			})}
		</div>
	);
}

function ChangedValue(props: { field: Field; before: unknown; after: unknown }): ReactNode {
	const { field, before, after } = props;
	const { referenceOptions } = use(FormContext);

	switch (field.kind) {
		case "text":
		case "textarea": {
			return (
				<p className="cms:px-3 cms:break-words cms:whitespace-pre-line">
					{diffText(String(before), String(after)).map(({ type, text }, index) =>
						type === "same" ? (
							text
						) : type === "added" ? (
							// oxlint-disable-next-line react/no-array-index-key
							<ins key={index} className={`cms:rounded-sm cms:underline ${addedStyles}`}>
								{text}
							</ins>
						) : (
							// oxlint-disable-next-line react/no-array-index-key
							<del key={index} className={`cms:rounded-sm cms:line-through ${removedStyles}`}>
								{text}
							</del>
						),
					)}
				</p>
			);
		}

		case "richText": {
			return (
				<ItemsDiff
					field={field}
					parts={diffRichText(
						before as RichTextDocument,
						after as RichTextDocument,
						referenceOptions,
					)}
				>
					{(content) => <Value field={field} value={{ type: "doc", content }} />}
				</ItemsDiff>
			);
		}

		case "array": {
			const { item } = field as ArrayField;

			return (
				<ItemsDiff
					field={field}
					parts={diffItems(before as Array<unknown>, after as Array<unknown>, isEqual)}
				>
					{(items) => (
						<ul className="cms:flex cms:flex-col cms:gap-2">
							{items.map((value, index) => (
								// oxlint-disable-next-line react/no-array-index-key
								<li key={index}>
									<Value field={item} value={value} />
								</li>
							))}
						</ul>
					)}
				</ItemsDiff>
			);
		}

		default: {
			return (
				<div className="cms:flex cms:flex-col cms:gap-2">
					<Removed>
						<Value field={field} value={before} />
					</Removed>
					<Added>
						<Value field={field} value={after} />
					</Added>
				</div>
			);
		}
	}
}

/** Sections in their new order. */
function MovedSections(props: { field: BlocksField; sections: unknown }): ReactNode {
	const { field, sections } = props;
	const { referenceOptions, translation } = use(FormContext);

	return (
		<ol className="cms:list-decimal cms:ps-8">
			{(sections as Array<{ id: string; type: string; data: Record<string, unknown> }>).map(
				({ id, type, data }) => {
					const block = field.blocks[type];

					if (block == null) {
						return null;
					}

					const summary = getSectionSummary(block, data, referenceOptions, translation?.locale);

					return (
						<li key={id}>
							{block.label}
							{summary != null && <span className="cms:text-muted-fg">{` ${summary}`}</span>}
						</li>
					);
				},
			)}
		</ol>
	);
}

function ChangeValue(props: { change: Change }): ReactNode {
	const { type, field, before, after } = props.change;

	switch (type) {
		case "added": {
			return (
				<Added>
					<Value field={field} value={after} />
				</Added>
			);
		}

		case "changed": {
			return <ChangedValue field={field} before={before} after={after} />;
		}

		case "moved": {
			return <MovedSections field={field as BlocksField} sections={after} />;
		}

		case "removed": {
			return (
				<Removed>
					<Value field={field} value={before} />
				</Removed>
			);
		}
	}
}

/** What changed in an entry. Must be rendered in the form, for the labels of references, and languages. */
export function ChangesList(props: { changes: ReadonlyArray<Change> }): ReactNode {
	const { changes } = props;
	const { translation } = use(FormContext);

	if (changes.length === 0) {
		return <p className="cms:text-sm/6 cms:text-muted-fg">Nothing changed.</p>;
	}

	return (
		<ul className="cms:flex cms:flex-col cms:gap-6">
			{changes.map((change) => {
				const { path, type, labels, locale } = change;
				const options = locale != null ? translation?.locales[locale] : undefined;

				return (
					<li key={path} className="cms:flex cms:flex-col cms:gap-2 cms:min-inline-0">
						<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2 cms:text-sm/6">
							<span className="cms:font-medium">{labels.join(" › ")}</span>
							{options != null && <Badge intent="outline">{options.label}</Badge>}
							<Badge intent={intents[type]}>{changeLabels[type]}</Badge>
						</div>
						<div
							className="cms:text-sm/6"
							{...(options != null ? getTextLanguage(locale!, options) : undefined)}
						>
							<ChangeValue change={change} />
						</div>
					</li>
				);
			})}
		</ul>
	);
}
