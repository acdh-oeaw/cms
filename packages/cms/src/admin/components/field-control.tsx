import {
	type CalendarDate,
	type ZonedDateTime,
	parseAbsoluteToLocal,
	parseDate,
} from "@internationalized/date";
import { AlertCircle, ChevronDown, Copy, Globe, Plus } from "lucide-react";
import { type ReactNode, createContext, use, useId, useState } from "react";

import { type IssuesByPath, type Path, getNestedIssues, toDotPath } from "./data.ts";
import { FieldLabel } from "./field-label.tsx";
import { ImageControl } from "./image-control.tsx";
import type { Option } from "./options.ts";
import { RichTextEditor } from "./rich-text-editor.tsx";
import {
	DragHandle,
	InsertionZone,
	ItemActions,
	SortableAnnouncer,
	type SortableItems,
	useSortableItems,
} from "./sortable-items.tsx";
import { Badge } from "./ui/badge.tsx";
import { Button, buttonStyles } from "./ui/button.tsx";
import { Checkbox, CheckboxField, CheckboxGroup } from "./ui/checkbox.tsx";
import { ComboBox, ComboBoxContent, ComboBoxInput, ComboBoxItem } from "./ui/combo-box.tsx";
import { DatePicker, DatePickerTrigger } from "./ui/date-picker.tsx";
import { Description, FieldError, Fieldset as FieldsetPrimitive, Legend } from "./ui/field.tsx";
import { Input } from "./ui/input.tsx";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "./ui/menu.tsx";
import { NumberField, NumberInput } from "./ui/number-field.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./ui/select.tsx";
import { TextField } from "./ui/text-field.tsx";
import { Text } from "./ui/text.tsx";
import { Textarea } from "./ui/textarea.tsx";
import type { Locales } from "../../schema/config.ts";
import { createDefaultValue } from "../../schema/fields.ts";
import type {
	ArrayField,
	Block,
	Blocks,
	BlocksField,
	Field,
	Fields,
	ImageField,
	MultiSelectField,
	NumberField as NumberFieldDescriptor,
	ObjectField,
	ReferenceField,
	SelectField as SelectFieldDescriptor,
	TranslatedBlock,
} from "../../schema/fields.ts";
import type { RichTextField } from "../../schema/rich-text.ts";

export interface FormContextValue {
	issues: IssuesByPath;
	/** Issues are only shown once the editor tried to save, rather than while they are still typing. */
	showIssues: boolean;
	referenceOptions: Readonly<Record<string, ReadonlyArray<Option>>>;
	/** The labels of all collections, by name. */
	collectionLabels: Readonly<Record<string, string>>;
	/** For blocks with translated fields. Not set for entries which are not translated. */
	translation?: {
		locales: Locales;
		/** The locale which is edited, in the whole form. */
		locale: string;
		onSelectLocale: (locale: string) => void;
		/** What the entry is translated to. */
		entryLocales: ReadonlyArray<string>;
		getValue: (path: Path) => unknown;
		/** Replaces the value at `path`, after asking for confirmation if there is one. */
		onCopyField: (params: { path: Path; source: Path; field: Field; sourceLabel: string }) => void;
		/** How often a field was copied, by dot path: remounts it, since the rich text editor owns its content. */
		copies: Readonly<Record<string, number>>;
	};
}

export const FormContext = createContext<FormContextValue>({
	issues: new Map(),
	showIssues: false,
	referenceOptions: {},
	collectionLabels: {},
});

function useIssues(path: Path, nested = false): Array<string> {
	const { issues, showIssues } = use(FormContext);

	if (!showIssues) {
		return [];
	}

	const key = toDotPath(path);

	return nested ? getNestedIssues(issues, key) : [...(issues.get(key) ?? [])];
}

/** The key of the "None" option of optional selects, which cannot clash with an option value. */
const noneOption = "\u0000none";

/** Stored as iso dates, i.e. `yyyy-mm-dd`. */
function toCalendarDate(value: unknown): CalendarDate | null {
	try {
		return typeof value === "string" && value !== "" ? parseDate(value) : null;
	} catch {
		return null;
	}
}

/** Stored as utc iso timestamps, edited in the browser's time zone. */
function toZonedDateTime(value: unknown): ZonedDateTime | null {
	try {
		return typeof value === "string" && value !== "" ? parseAbsoluteToLocal(value) : null;
	} catch {
		return null;
	}
}

export interface FieldControlProps {
	field: Field;
	path: Path;
	value: unknown;
	onChange: (value: unknown) => void;
}

export function FieldControl(props: FieldControlProps): ReactNode {
	const { field, path, value, onChange } = props;
	const { referenceOptions } = use(FormContext);
	const errors = useIssues(path, field.kind === "richText");

	/** Validation is shown by the form, so react aria's own validation is turned off with `validationBehavior`. */
	const common = {
		isInvalid: errors.length > 0,
		validationBehavior: "aria" as const,
	};

	const label = (
		<FieldLabel label={field.label} description={field.description} isOptional={field.optional} />
	);
	const error = <FieldError>{errors.join(" ")}</FieldError>;

	/** Optional fields store `undefined` rather than an empty string, which e.g. an email field would reject. */
	function onTextChange(text: string): void {
		onChange(field.optional === true && text === "" ? undefined : text);
	}

	if (field.readOnly === true) {
		return <ReadOnlyValue label={field.label} value={value} />;
	}

	switch (field.kind) {
		case "text":
		case "url":
		case "email": {
			return (
				<TextField
					{...common}
					type={field.kind}
					value={typeof value === "string" ? value : ""}
					onChange={onTextChange}
				>
					{label}
					<Input />
					{error}
				</TextField>
			);
		}

		case "textarea": {
			return (
				<TextField
					{...common}
					value={typeof value === "string" ? value : ""}
					onChange={onTextChange}
				>
					{label}
					<Textarea rows={3} />
					{error}
				</TextField>
			);
		}

		case "date": {
			return (
				<DatePicker
					{...common}
					value={toCalendarDate(value)}
					onChange={(date) => {
						onTextChange(date?.toString() ?? "");
					}}
					className="cms:sm:max-inline-60"
				>
					{label}
					<DatePickerTrigger />
					{error}
				</DatePicker>
			);
		}

		case "datetime": {
			return (
				<DatePicker
					{...common}
					granularity="minute"
					value={toZonedDateTime(value)}
					onChange={(date) => {
						onTextChange(date?.toAbsoluteString() ?? "");
					}}
					className="cms:sm:max-inline-80"
				>
					{label}
					<DatePickerTrigger />
					{error}
				</DatePicker>
			);
		}

		case "number": {
			return (
				<NumberField
					{...common}
					formatOptions={
						(field as NumberFieldDescriptor).integer ? { maximumFractionDigits: 0 } : undefined
					}
					value={typeof value === "number" ? value : Number.NaN}
					onChange={onChange}
					className="cms:sm:max-inline-60"
				>
					{label}
					<NumberInput />
					{error}
				</NumberField>
			);
		}

		case "boolean": {
			return (
				<CheckboxField {...common} isSelected={value === true} onChange={onChange}>
					<Checkbox>{field.label}</Checkbox>
					{field.description != null && <Description>{field.description}</Description>}
					{error}
				</CheckboxField>
			);
		}

		case "select": {
			const { options } = field as SelectFieldDescriptor;
			/** A selection cannot be cleared otherwise. */
			const items =
				field.optional === true ? [{ value: noneOption, label: "None" }, ...options] : options;

			return (
				<Select
					{...common}
					value={typeof value === "string" && value !== "" ? value : null}
					onChange={(key) => {
						onTextChange(key == null || key === noneOption ? "" : String(key));
					}}
				>
					{label}
					<SelectTrigger />
					{error}
					<SelectContent items={items}>
						{(option) => <SelectItem id={option.value}>{option.label}</SelectItem>}
					</SelectContent>
				</Select>
			);
		}

		case "multiSelect": {
			return (
				<CheckboxGroup
					{...common}
					value={Array.isArray(value) ? (value as Array<string>) : []}
					onChange={onChange}
				>
					{label}
					{(field as MultiSelectField).options.map((option) => (
						<CheckboxField key={option.value} value={option.value}>
							<Checkbox>{option.label}</Checkbox>
						</CheckboxField>
					))}
					{error}
				</CheckboxGroup>
			);
		}

		case "reference": {
			const options = referenceOptions[(field as ReferenceField).collection] ?? [];

			return (
				<ComboBox
					{...common}
					defaultItems={options}
					menuTrigger="focus"
					value={typeof value === "string" && value !== "" ? value : null}
					onChange={(key) => {
						onTextChange(key == null ? "" : String(key));
					}}
				>
					{label}
					<ComboBoxInput placeholder="Search…" />
					{error}
					<ComboBoxContent>
						{(option: Option) => <ComboBoxItem id={option.id}>{option.label}</ComboBoxItem>}
					</ComboBoxContent>
				</ComboBox>
			);
		}

		case "image": {
			const options = referenceOptions[(field as ImageField).collection] ?? [];

			return (
				<ImageControl
					label={field.label}
					description={field.description}
					isOptional={field.optional}
					errors={errors}
					options={options}
					value={typeof value === "string" ? value : ""}
					onChange={(id) => {
						onChange(field.optional === true && id === "" ? undefined : id);
					}}
				/>
			);
		}

		case "object": {
			return <ObjectControl {...props} field={field as ObjectField} errors={errors} />;
		}

		case "array": {
			return <ArrayControl {...props} field={field as ArrayField} errors={errors} />;
		}

		case "blocks": {
			return <BlocksControl {...props} field={field as BlocksField} errors={errors} />;
		}

		case "richText": {
			return (
				<RichTextEditor
					field={field as RichTextField}
					value={value}
					onChange={onChange}
					errors={errors}
				/>
			);
		}

		default: {
			return (
				<Text className="cms:text-danger-subtle-fg">Unsupported field type "{field.kind}".</Text>
			);
		}
	}
}

function ReadOnlyValue(props: { label: string; value: unknown }): ReactNode {
	const { label, value } = props;

	return (
		<div className="cms:flex cms:flex-col cms:gap-1">
			<span className="cms:text-sm/6 cms:font-medium cms:text-fg">{label}</span>
			<span className="cms:text-sm/6 cms:break-all cms:text-muted-fg">
				{typeof value === "string" || typeof value === "number" || typeof value === "boolean"
					? String(value)
					: "–"}
			</span>
		</div>
	);
}

/** Renders a group of fields, e.g. a collection's, an object's, or a block's. */
export function FieldsControl(props: {
	fields: Fields;
	path: Path;
	value: unknown;
	onChange: (value: unknown) => void;
}): ReactNode {
	const { fields, path, value, onChange } = props;
	const data = value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
	const { translation } = use(FormContext);
	const isTranslated =
		translation != null && path.at(-2) === "translations" && path.at(-1) === translation.locale;

	return (
		<div className="cms:flex cms:flex-col cms:gap-6">
			{Object.entries(fields).map(([name, field]) => {
				const controlProps: FieldControlProps = {
					field,
					path: [...path, name],
					value: data[name],
					onChange(fieldValue) {
						const next = { ...data };

						if (fieldValue === undefined) {
							// oxlint-disable-next-line typescript/no-dynamic-delete
							delete next[name];
						} else {
							next[name] = fieldValue;
						}

						onChange(next);
					},
				};

				return isTranslated ? (
					<TranslatedFieldControl key={name} {...controlProps} />
				) : (
					<FieldControl key={name} {...controlProps} />
				);
			})}
		</div>
	);
}

/** Whether nothing was entered yet, e.g. in a rich text field. */
export function isEmptyValue(field: Field, value: unknown): boolean {
	return (
		value == null || value === "" || JSON.stringify(value) === JSON.stringify(field.defaultValue())
	);
}

/** Tells the language of a translated field, and copies its value from another one. */
function TranslatedFieldControl(props: FieldControlProps): ReactNode {
	const { field, path } = props;
	const { translation } = use(FormContext);

	if (translation == null) {
		return <FieldControl {...props} />;
	}

	const { locales, locale, copies, getValue, onCopyField } = translation;
	const { label } = locales[locale]!;
	const sources = Object.keys(locales).flatMap((name) => {
		const source = [...path.slice(0, -2), name, path.at(-1)!];

		return name !== locale && !isEmptyValue(field, getValue(source))
			? [{ id: name, label: locales[name]!.label, source }]
			: [];
	});

	return (
		<div className="cms:relative">
			<FieldControl key={copies[toDotPath(path)] ?? 0} {...props} />
			<div className="cms:absolute cms:inset-e-0 cms:-inset-bs-1">
				{sources.length === 0 || field.readOnly === true ? (
					<span className="cms:flex cms:items-center cms:gap-1.5 cms:px-2 cms:text-xs/7 cms:text-muted-fg">
						<Globe aria-hidden={true} className="cms:block-3 cms:inline-3" />
						{label}
					</span>
				) : (
					<Menu>
						<MenuTrigger
							aria-label={`${field.label} in ${label}: copy from another language`}
							className={buttonStyles({ intent: "plain", size: "xs" })}
						>
							<Globe aria-hidden={true} />
							{label}
							<ChevronDown aria-hidden={true} />
						</MenuTrigger>
						<MenuContent
							placement="bottom end"
							items={sources}
							onAction={(key) => {
								const item = sources.find(({ id }) => id === key)!;

								onCopyField({ path, source: item.source, field, sourceLabel: item.label });
							}}
						>
							{(item) => (
								<MenuItem id={item.id} textValue={`Copy from ${item.label}`}>
									<Copy aria-hidden={true} />
									<MenuLabel>Copy from {item.label}</MenuLabel>
								</MenuItem>
							)}
						</MenuContent>
					</Menu>
				)}
			</div>
		</div>
	);
}

function Fieldset(props: {
	legend: string;
	description?: string;
	errors: Array<string>;
	children: ReactNode;
}): ReactNode {
	const { legend, description, errors, children } = props;

	return (
		<FieldsetPrimitive className="cms:flex cms:flex-col cms:gap-4 cms:rounded-lg cms:border cms:border-border cms:bg-muted/50 cms:p-4 cms:min-inline-0">
			<Legend className="cms:px-1 cms:text-sm/6">{legend}</Legend>
			{description != null && <Text className="cms:-mbs-3">{description}</Text>}
			{children}
			{errors.length > 0 && <Text className="cms:text-danger-subtle-fg">{errors.join(" ")}</Text>}
		</FieldsetPrimitive>
	);
}

function ObjectControl(
	props: FieldControlProps & { field: ObjectField; errors: Array<string> },
): ReactNode {
	const { field, path, value, onChange, errors } = props;

	return (
		<Fieldset legend={field.label} description={field.description} errors={errors}>
			<FieldsControl fields={field.fields} path={path} value={value} onChange={onChange} />
		</Fieldset>
	);
}

function ArrayControl(
	props: FieldControlProps & { field: ArrayField; errors: Array<string> },
): ReactNode {
	const { field, path, value, onChange, errors } = props;
	const items = Array.isArray(value) ? (value as Array<unknown>) : [];

	function getLabel(index: number): string {
		return `${field.item.label} ${String(index + 1)}`;
	}

	const sortable = useSortableItems({ items, onChange, getLabel });

	return (
		<Fieldset legend={field.label} description={field.description} errors={errors}>
			{items.length > 0 && (
				<ol className="cms:flex cms:flex-col cms:gap-3">
					{items.map((item, index) => {
						const label = getLabel(index);

						return (
							<li key={sortable.keys[index]}>
								<InsertionZone
									sortable={sortable}
									position={index}
									label={`before ${label}`}
									className="cms:mbe-3"
								/>
								{/* The item actions go below the field on narrow viewports, where they would leave it too little room. */}
								<div
									className={`cms:grid cms:grid-cols-[auto_minmax(0,1fr)] cms:items-end cms:gap-2 cms:sm:grid-cols-[auto_minmax(0,1fr)_auto] ${sortable.dragging === index ? "cms:opacity-50" : ""}`}
								>
									<div className="cms:pbe-1">
										<DragHandle sortable={sortable} index={index} label={label} />
									</div>
									<div className="cms:flex-1 cms:min-inline-0">
										<FieldControl
											field={{ ...field.item, label }}
											path={[...path, index]}
											value={item}
											onChange={(itemValue) => {
												sortable.update(index, itemValue);
											}}
										/>
									</div>
									<div className="cms:col-start-2 cms:justify-self-end cms:pbe-1 cms:sm:col-start-auto">
										<ItemActions label={label} index={index} sortable={sortable} />
									</div>
								</div>
								{index === items.length - 1 && (
									<InsertionZone
										sortable={sortable}
										position={items.length}
										label="at the end"
										className="cms:mbs-3"
									/>
								)}
							</li>
						);
					})}
				</ol>
			)}
			<SortableAnnouncer sortable={sortable} />
			<div>
				<Button
					intent="outline"
					size="sm"
					onPress={() => {
						sortable.add(field.item.defaultValue());
					}}
				>
					<Plus aria-hidden={true} />
					Add {field.item.label.toLowerCase()}
				</Button>
			</div>
		</Fieldset>
	);
}

interface BlockValue {
	type: string;
	data: unknown;
}

type AnyBlock = Block | TranslatedBlock;

function toRecord(value: unknown): Record<string, unknown> {
	return value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** The first text of a block, e.g. its title - to tell sections apart while they are collapsed. */
function getBlockSummary(
	block: AnyBlock,
	data: unknown,
	locale: string | undefined,
): string | undefined {
	const values = toRecord(data);
	const translations = toRecord(values.translations);
	/** In another language, rather than none. */
	const translation = toRecord(
		(locale != null ? translations[locale] : undefined) ?? Object.values(translations)[0],
	);

	for (const [name, field] of [
		...Object.entries(block.translatedFields ?? {}),
		...Object.entries(block.fields),
	]) {
		const value = translation[name] ?? values[name];

		if (
			(field.kind === "text" || field.kind === "textarea") &&
			typeof value === "string" &&
			value.trim() !== ""
		) {
			return value;
		}
	}

	return undefined;
}

/** The translated fields of a block, in the locale which is edited. */
function BlockTranslationControl(props: {
	block: TranslatedBlock;
	path: Path;
	value: unknown;
	onChange: (value: unknown) => void;
}): ReactNode {
	const { block, path, value, onChange } = props;
	const { translation: context } = use(FormContext);

	if (context == null) {
		return null;
	}

	const { locales, locale, entryLocales } = context;
	const { label } = locales[locale]!;
	const data = toRecord(value);
	const translations = toRecord(data.translations);

	function update(translation: unknown): void {
		onChange({ ...data, translations: { ...translations, [locale]: translation } });
	}

	return (
		<div>
			{translations[locale] != null ? (
				/** Remounts, since e.g. the rich text editor keeps its own state. */
				<FieldsControl
					key={locale}
					fields={block.translatedFields}
					path={[...path, "translations", locale]}
					value={translations[locale]}
					onChange={update}
				/>
			) : entryLocales.includes(locale) ? (
				<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2">
					<Text>This section is not translated to {label} yet.</Text>
					<Button
						intent="outline"
						size="sm"
						onPress={() => {
							update(createDefaultValue(block.translatedFields));
						}}
					>
						<Plus aria-hidden={true} />
						Add translation
					</Button>
				</div>
			) : (
				<Text>This entry is not translated to {label} yet. Add the translation above.</Text>
			)}
		</div>
	);
}

function BlockItem(props: {
	item: BlockValue;
	block: AnyBlock | undefined;
	index: number;
	label: string;
	path: Path;
	isCollapsed: boolean;
	onToggle: () => void;
	sortable: SortableItems<BlockValue>;
}): ReactNode {
	const { item, block, index, label, path, isCollapsed, onToggle, sortable } = props;
	const count = sortable.keys.length;
	/** Collapsed sections hide their fields' errors, so they are summarised in the header instead. */
	const hasErrors = useIssues([...path, index], true).length > 0;
	const contentId = useId();
	const { translation } = use(FormContext);
	const summary =
		block != null ? getBlockSummary(block, item.data, translation?.locale) : undefined;

	return (
		<li>
			<InsertionZone
				sortable={sortable}
				position={index}
				label={`before ${label}`}
				className="cms:mbe-3"
			/>
			<div
				className={`cms:rounded-lg cms:border cms:border-border cms:bg-bg cms:p-2 cms:shadow-xs ${sortable.dragging === index ? "cms:opacity-50" : ""}`}
			>
				<div className="cms:flex cms:items-center cms:gap-1">
					<DragHandle sortable={sortable} index={index} label={label} />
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
					<ItemActions label={label} index={index} sortable={sortable} />
				</div>
				<div id={contentId} hidden={isCollapsed} className="cms:px-2 cms:pbs-4 cms:pbe-2">
					{block != null ? (
						<div className="cms:flex cms:flex-col cms:gap-6">
							{block.translatedFields != null && (
								<BlockTranslationControl
									block={block}
									path={[...path, index, "data"]}
									value={item.data}
									onChange={(data) => {
										sortable.update(index, { ...item, data });
									}}
								/>
							)}
							{(block.translatedFields == null || Object.keys(block.fields).length > 0) && (
								<FieldsControl
									fields={block.fields}
									path={[...path, index, "data"]}
									value={item.data}
									onChange={(data) => {
										sortable.update(index, { ...item, data });
									}}
								/>
							)}
						</div>
					) : (
						<Text className="cms:text-danger-subtle-fg">Unknown block type "{item.type}".</Text>
					)}
				</div>
			</div>
			{index === count - 1 && (
				<InsertionZone
					sortable={sortable}
					position={count}
					label="at the end"
					className="cms:mbs-3"
				/>
			)}
		</li>
	);
}

function BlocksControl(
	props: FieldControlProps & { field: BlocksField; errors: Array<string> },
): ReactNode {
	const { field, path, value, onChange, errors } = props;
	const items = Array.isArray(value) ? (value as Array<BlockValue>) : [];
	const blocks: Blocks = field.blocks;
	const { translation } = use(FormContext);

	function getLabel(index: number): string {
		const item = items[index]!;

		return `${blocks[item.type]?.label ?? item.type} ${String(index + 1)}`;
	}

	const sortable = useSortableItems({ items, onChange, getLabel });
	/** By item key, so that it moves along with its item. */
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
	const isAllCollapsed = sortable.keys.every((key) => collapsed.has(key));

	return (
		<Fieldset legend={field.label} description={field.description} errors={errors}>
			{items.length > 0 && (
				<ol className="cms:flex cms:flex-col cms:gap-3">
					{items.map((item, index) => {
						const key = sortable.keys[index]!;

						return (
							<BlockItem
								key={key}
								item={item}
								block={blocks[item.type]}
								index={index}
								label={getLabel(index)}
								path={path}
								isCollapsed={collapsed.has(key)}
								onToggle={() => {
									const next = new Set(collapsed);

									if (!next.delete(key)) {
										next.add(key);
									}

									setCollapsed(next);
								}}
								sortable={sortable}
							/>
						);
					})}
				</ol>
			)}
			<SortableAnnouncer sortable={sortable} />
			<div className="cms:flex cms:flex-wrap cms:items-center cms:justify-between cms:gap-2">
				<Menu>
					<MenuTrigger className={buttonStyles({ intent: "outline", size: "sm" })}>
						<Plus aria-hidden={true} />
						Add section
						<ChevronDown aria-hidden={true} />
					</MenuTrigger>
					<MenuContent
						placement="bottom start"
						items={Object.entries(blocks).map(([type, block]) => {
							return { id: type, label: block.label };
						})}
						onAction={(type) => {
							const block = blocks[String(type)]!;

							sortable.add({
								type: String(type),
								data: {
									...block.defaultValue(),
									/** To the same languages as the entry, which would not be valid otherwise. */
									...(block.translatedFields != null
										? {
												translations: Object.fromEntries(
													(translation?.entryLocales ?? []).map((locale) => [
														locale,
														createDefaultValue(block.translatedFields),
													]),
												),
											}
										: {}),
								},
							});
						}}
					>
						{(item) => (
							<MenuItem id={item.id} textValue={item.label}>
								<MenuLabel>{item.label}</MenuLabel>
							</MenuItem>
						)}
					</MenuContent>
				</Menu>
				{items.length > 1 && (
					<Button
						intent="plain"
						size="sm"
						onPress={() => {
							setCollapsed(isAllCollapsed ? new Set() : new Set(sortable.keys));
						}}
					>
						{isAllCollapsed ? "Expand all" : "Collapse all"}
					</Button>
				)}
			</div>
		</Fieldset>
	);
}
