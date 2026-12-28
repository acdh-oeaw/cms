import {
	type CalendarDate,
	type ZonedDateTime,
	parseAbsoluteToLocal,
	parseDate,
} from "@internationalized/date";
import { ChevronDown, Copy, Globe, Plus } from "lucide-react";
import {
	type ReactNode,
	createContext,
	memo,
	use,
	useCallback,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";

import {
	CollapseButton,
	CollapsibleContent,
	getSummary,
	hasLongFields,
	useCollapsedItems,
} from "./collapsible.tsx";
import { type IssuesByPath, type Path, getNestedIssues, toDotPath } from "../../editor/form.ts";
import { getIssueMessage } from "../shared/messages.ts";
import { FieldLabel } from "./field-label.tsx";
import { ImageControl } from "./image-control.tsx";
import { getTextLanguage } from "../../editor/language.ts";
import { TextLanguageContext } from "./text-language-context.ts";
import type { Option } from "../../editor/options.ts";
import { OriginalValue } from "./original-value.tsx";
import { RichTextEditor } from "./rich-text-editor.tsx";
import {
	DragHandle,
	InsertionZone,
	ItemActions,
	SortableAnnouncer,
	type SortableItems,
	type SortableList,
	useSortableItems,
} from "./sortable-items.tsx";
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
import { createSectionId, renewSectionIds } from "../../schema/section-ids.ts";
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
	UrlField,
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
		/** Shown next to translated fields, to translate from. */
		compareLocale: string | undefined;
		onCompare: (locale: string | undefined) => void;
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

/**
 * Reads any value of the entry, e.g. in another language. On its own, since it changes on every keystroke, and everything
 * which uses a context renders again whenever that changes.
 */
export const GetValueContext = createContext<(path: Path) => unknown>(() => undefined);

function useIssues(path: Path, nested = false): Array<string> {
	const { issues, showIssues } = use(FormContext);

	if (!showIssues) {
		return [];
	}

	const key = toDotPath(path);

	return (nested ? getNestedIssues(issues, key) : (issues.get(key) ?? [])).map((reason) =>
		getIssueMessage(reason),
	);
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

/** Fields are plain objects, which are partly created while rendering, e.g. with the label of an array item. */
function isSameField(a: Field, b: Field): boolean {
	if (a === b) {
		return true;
	}

	const keys = Object.keys(a) as Array<keyof Field>;

	return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/**
 * Only renders again when its own value changes, because some fields are slow to render, e.g. references to one of many
 * entries, and the whole form renders on every keystroke.
 */
export function FieldControl(props: FieldControlProps): ReactNode {
	const { onChange } = props;
	const latestOnChange = useRef(onChange);

	/** `onChange` replaces the value in the current data of the form, so it must not be an earlier one. */
	useLayoutEffect(() => {
		latestOnChange.current = onChange;
	}, [onChange]);

	const stableOnChange = useCallback((value: unknown) => {
		latestOnChange.current(value);
	}, []);

	return <MemoizedFieldControl {...props} onChange={stableOnChange} />;
}

const MemoizedFieldControl = memo(FieldInput, (a, b) => {
	return (
		a.value === b.value &&
		a.onChange === b.onChange &&
		toDotPath(a.path) === toDotPath(b.path) &&
		isSameField(a.field, b.field)
	);
});

function FieldInput(props: FieldControlProps): ReactNode {
	const { field, path, value, onChange } = props;
	const { referenceOptions } = use(FormContext);
	const language = use(TextLanguageContext);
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
			const isRelativeUrl = field.kind === "url" && (field as UrlField).allowRelative;

			return (
				<TextField
					{...common}
					/** Browsers expect absolute urls in url inputs, so for others only the keyboard is the one for urls. */
					type={isRelativeUrl ? "text" : field.kind}
					inputMode={isRelativeUrl ? "url" : undefined}
					value={typeof value === "string" ? value : ""}
					onChange={onTextChange}
				>
					{label}
					{/* Urls, and email addresses are not in a language. */}
					<Input {...(field.kind === "text" ? language : undefined)} />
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
					<Textarea rows={3} {...language} />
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
			/** Otherwise, the input is just empty, although there is a value. */
			const isMissing =
				typeof value === "string" && value !== "" && !options.some(({ id }) => id === value);
			const description = [
				field.description,
				isMissing && `Missing entry “${value}”: it is not published, or does not exist anymore.`,
			]
				.filter((sentence) => typeof sentence === "string")
				.join(" ");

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
					<FieldLabel
						label={field.label}
						description={description !== "" ? description : undefined}
						isOptional={field.optional}
					/>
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
	const getValue = use(GetValueContext);
	const localeName = translation?.locale;
	const options = localeName != null ? translation?.locales[localeName] : undefined;
	/** Keeps its identity, so that not every field renders again on every keystroke. */
	const language = useMemo(
		() =>
			localeName != null && options != null ? getTextLanguage(localeName, options) : undefined,
		[localeName, options],
	);

	if (translation == null) {
		return <FieldControl {...props} />;
	}

	const { locales, locale, compareLocale, copies, onCopyField } = translation;
	const { label } = locales[locale]!;
	const getSource = (name: string): Path => [...path.slice(0, -2), name, path.at(-1)!];
	const original = compareLocale != null ? getValue(getSource(compareLocale)) : undefined;
	const sources = Object.keys(locales).flatMap((name) => {
		const source = getSource(name);

		return name !== locale && !isEmptyValue(field, getValue(source))
			? [{ id: name, label: locales[name]!.label, source }]
			: [];
	});

	const control = (
		<div className="cms:relative cms:min-inline-0">
			<TextLanguageContext value={language}>
				<FieldControl key={copies[toDotPath(path)] ?? 0} {...props} />
			</TextLanguageContext>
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

	if (compareLocale == null) {
		return control;
	}

	return (
		<div className="cms:grid cms:gap-3 cms:xl:grid-cols-2 cms:xl:gap-6">
			{control}
			<OriginalValue
				field={field}
				value={original}
				isEmpty={isEmptyValue(field, original)}
				locale={compareLocale}
				options={locales[compareLocale]!}
			/>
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

	const sortable = useSortableItems({
		items,
		onChange,
		getLabel,
		copyItem: (item) => renewSectionIds(field.item, item),
	});
	const collapsed = useCollapsedItems(sortable.keys);
	const isCollapsible =
		field.item.kind === "object" &&
		field.item.readOnly !== true &&
		hasLongFields((field.item as ObjectField).fields);

	return (
		<Fieldset legend={field.label} description={field.description} errors={errors}>
			{items.length > 0 && (
				<ol className="cms:flex cms:flex-col cms:gap-3">
					{items.map((item, index) => {
						const label = getLabel(index);
						const key = sortable.keys[index]!;

						if (isCollapsible) {
							return (
								<ObjectItem
									key={key}
									field={field.item as ObjectField}
									value={item}
									index={index}
									label={label}
									path={[...path, index]}
									isCollapsed={collapsed.isCollapsed(key)}
									onToggle={() => {
										collapsed.toggle(key);
									}}
									sortable={sortable}
								/>
							);
						}

						return (
							<li key={key}>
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
			<div className="cms:flex cms:flex-wrap cms:items-center cms:justify-between cms:gap-2">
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
				{isCollapsible && items.length > 1 && (
					<CollapseAllButton
						isAllCollapsed={collapsed.isAllCollapsed}
						onPress={collapsed.toggleAll}
					/>
				)}
			</div>
		</Fieldset>
	);
}

interface BlockValue {
	id?: string;
	type: string;
	data: unknown;
}

type AnyBlock = Block | TranslatedBlock;

function toRecord(value: unknown): Record<string, unknown> {
	return value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function useBlockSummary(block: AnyBlock | undefined, data: unknown): string | undefined {
	const { referenceOptions, translation: context } = use(FormContext);

	if (block == null) {
		return undefined;
	}

	const values = toRecord(data);
	const translations = toRecord(values.translations);
	/** In another language, rather than none. */
	const translation = toRecord(
		(context != null ? translations[context.locale] : undefined) ?? Object.values(translations)[0],
	);

	return getSummary(
		{ ...block.translatedFields, ...block.fields },
		{ ...values, ...translation },
		referenceOptions,
	);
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

/** An item of a list which can be collapsed, with everything else about it in the header. */
function CollapsibleItem(props: {
	index: number;
	label: string;
	summary: string | undefined;
	path: Path;
	isCollapsed: boolean;
	onToggle: () => void;
	sortable: SortableList;
	children: ReactNode;
}): ReactNode {
	const { index, label, summary, path, isCollapsed, onToggle, sortable, children } = props;
	const count = sortable.keys.length;
	const hasErrors = useIssues(path, true).length > 0;
	const contentId = useId();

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
					<CollapseButton
						label={label}
						summary={summary}
						isCollapsed={isCollapsed}
						hasErrors={hasErrors}
						contentId={contentId}
						onToggle={onToggle}
					/>
					<ItemActions label={label} index={index} sortable={sortable} />
				</div>
				<CollapsibleContent
					id={contentId}
					isCollapsed={isCollapsed}
					className="cms:px-2 cms:pbs-4 cms:pbe-2"
				>
					{children}
				</CollapsibleContent>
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

function CollapseAllButton(props: { isAllCollapsed: boolean; onPress: () => void }): ReactNode {
	return (
		<Button intent="plain" size="sm" onPress={props.onPress}>
			{props.isAllCollapsed ? "Expand all" : "Collapse all"}
		</Button>
	);
}

/** An item of an array of objects with e.g. lists, or long texts. */
function ObjectItem(props: {
	field: ObjectField;
	value: unknown;
	index: number;
	label: string;
	path: Path;
	isCollapsed: boolean;
	onToggle: () => void;
	sortable: SortableItems<unknown>;
}): ReactNode {
	const { field, value, index, path, sortable } = props;
	const { referenceOptions } = use(FormContext);
	const errors = useIssues(path);

	return (
		<CollapsibleItem
			{...props}
			summary={getSummary(field.fields, toRecord(value), referenceOptions)}
		>
			{field.description != null && <Text className="cms:mbe-4">{field.description}</Text>}
			<FieldsControl
				fields={field.fields}
				path={path}
				value={value}
				onChange={(itemValue) => {
					sortable.update(index, itemValue);
				}}
			/>
			{errors.length > 0 && (
				<Text className="cms:mbs-4 cms:text-danger-subtle-fg">{errors.join(" ")}</Text>
			)}
		</CollapsibleItem>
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
	const { item, block, index, path, sortable } = props;
	const summary = useBlockSummary(block, item.data);

	function update(data: unknown): void {
		sortable.update(index, { ...item, data });
	}

	return (
		<CollapsibleItem {...props} summary={summary}>
			{block != null ? (
				<div className="cms:flex cms:flex-col cms:gap-6">
					{block.translatedFields != null && (
						<BlockTranslationControl
							block={block}
							path={[...path, "data"]}
							value={item.data}
							onChange={update}
						/>
					)}
					{(block.translatedFields == null || Object.keys(block.fields).length > 0) && (
						<FieldsControl
							fields={block.fields}
							path={[...path, "data"]}
							value={item.data}
							onChange={update}
						/>
					)}
				</div>
			) : (
				<Text className="cms:text-danger-subtle-fg">Unknown block type "{item.type}".</Text>
			)}
		</CollapsibleItem>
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

	const sortable = useSortableItems({
		items,
		onChange,
		getLabel,
		copyItem: (item) => (renewSectionIds(field, [item]) as Array<BlockValue>)[0]!,
	});
	const collapsed = useCollapsedItems(sortable.keys);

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
								path={[...path, index]}
								isCollapsed={collapsed.isCollapsed(key)}
								onToggle={() => {
									collapsed.toggle(key);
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
								id: createSectionId(),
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
					<CollapseAllButton
						isAllCollapsed={collapsed.isAllCollapsed}
						onPress={collapsed.toggleAll}
					/>
				)}
			</div>
		</Fieldset>
	);
}
