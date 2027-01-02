import * as v from "valibot";

import { createMessage } from "./messages.ts";
import { isSafeHref } from "./safe-href.ts";

/**
 * Describes one field of a collection, singleton, or block. Validation is delegated to the valibot `schema`; everything
 * else is read by the admin ui to render a form widget, which is selected by `kind`.
 *
 * Field descriptors are imported by both the server and the admin ui, so they must not reference server-only code.
 */
export interface Field<
	TKind extends string = string,
	TSchema extends v.GenericSchema = v.GenericSchema,
> {
	readonly kind: TKind;
	readonly label: string;
	readonly description?: string;
	readonly optional?: boolean;
	/** Shown, but not editable - e.g. metadata of an uploaded file. Changes are refused, except by the role `system`. */
	readonly readOnly?: boolean;
	readonly schema: TSchema;
	/** Used when creating a new entry. May be invalid, e.g. an empty title, which the editor has to fill in. */
	readonly defaultValue: () => v.InferOutput<TSchema>;
	/** Whether the default was set in the config, i.e. is not only the empty value of the field. `optional()` keeps it. */
	readonly hasDefaultValue?: boolean;
	/** Whether the default is from a function, and may be another one each time. Not allowed for `readOnly()` fields. */
	readonly hasDynamicDefaultValue?: boolean;
	/**
	 * Only set for fields which contain blocks with translated fields: returns the same field, for the locales of the
	 * config, which are not known when a field is created.
	 */
	readonly withLocales?: (locales: ReadonlyArray<string>) => Field;
}

export type Fields = Readonly<Record<string, Field>>;

export type FieldsSchema<TFields extends Fields> = v.ObjectSchema<
	{ -readonly [K in keyof TFields]: TFields[K]["schema"] },
	undefined
>;

export type InferFields<TFields extends Fields> = v.InferOutput<FieldsSchema<TFields>>;

type Simplify<T> = { [K in keyof T]: T[K] } & {};

/**
 * The value of a field in one locale. Only differs from the stored value for fields which contain blocks. Optional fields
 * are handled below: `undefined` is only part of `~localized` because it does not exist at runtime.
 */
type LocalizedValue<TField extends Field> = "~localized" extends keyof TField
	? NonNullable<TField["~localized"]>
	: v.InferOutput<TField["schema"]>;

/** Like `InferFields`, but with the values of blocks' translated fields in one locale. */
export type InferLocalizedFields<TFields extends Fields> = Simplify<
	{
		-readonly [
			K in keyof TFields as undefined extends v.InferOutput<TFields[K]["schema"]> ? never : K
		]: LocalizedValue<TFields[K]>;
	} & {
		-readonly [
			K in keyof TFields as undefined extends v.InferOutput<TFields[K]["schema"]> ? K : never
		]?: LocalizedValue<TFields[K]> | undefined;
	}
>;

/** A field, or group of fields, whose value has translations somewhere below. */
export function hasTranslations(fields: Fields): boolean {
	return Object.values(fields).some((field) => field.withLocales != null);
}

export function withLocales<TFields extends Fields>(
	fields: TFields,
	locales: ReadonlyArray<string>,
): TFields {
	return Object.fromEntries(
		Object.entries(fields).map(([name, field]) => [name, field.withLocales?.(locales) ?? field]),
	) as unknown as TFields;
}

export interface FieldParams<TValue> {
	label: string;
	description?: string;
	/** Additional valibot actions, e.g. `v.maxLength(300)`, applied after the field's own validation. */
	validation?: ReadonlyArray<v.GenericPipeItem<TValue, TValue>>;
}

/** Functions are called for every new entry, in the browser. */
export type DefaultValue<TValue> = TValue | (() => TValue);

export interface DefaultValueParams<TValue> {
	/** For new entries, items, and blocks. Existing ones do not change. */
	defaultValue?: DefaultValue<TValue>;
}

/** Without a default, fields start with their empty value, unless they are optional. */
function createDefault<TValue>(
	defaultValue: DefaultValue<TValue> | undefined,
	emptyValue: TValue,
): { defaultValue: () => TValue; hasDefaultValue: boolean; hasDynamicDefaultValue: boolean } {
	return {
		defaultValue: () => {
			return typeof defaultValue === "function"
				? (defaultValue as () => TValue)()
				: (defaultValue ?? emptyValue);
		},
		hasDefaultValue: defaultValue !== undefined,
		hasDynamicDefaultValue: typeof defaultValue === "function",
	};
}

/** Entry ids double as path segments in the repository and in urls. */
export const EntryIdSchema = v.pipe(
	v.string(),
	v.regex(
		/^[a-z0-9]+(?:-[a-z0-9]+)*$/,
		createMessage(
			{ code: "slug" },
			"Must only contain lowercase letters, digits, and single hyphens.",
		),
	),
);

/** `v.pipe()` only accepts a fixed number of arguments, which a runtime array of actions cannot be spread into. */
export function refine<TValue>(
	schema: v.GenericSchema<unknown, TValue>,
	validation: ReadonlyArray<v.GenericPipeItem<TValue, TValue>> = [],
): v.GenericSchema<TValue> {
	if (validation.length === 0) {
		return schema as v.GenericSchema<TValue>;
	}

	// oxlint-disable-next-line typescript/no-explicit-any, typescript/no-unsafe-argument
	return v.pipe(schema, ...(validation as Array<any>)) as v.GenericSchema<TValue>;
}

export function optional<TField extends Field>(
	field: TField,
): Omit<TField, "defaultValue" | "optional" | "schema"> &
	Field<TField["kind"], v.OptionalSchema<TField["schema"], undefined>> & {
		readonly optional: true;
	} {
	return {
		...field,
		optional: true,
		schema: v.optional(field.schema),
		defaultValue: () => (field.hasDefaultValue === true ? field.defaultValue() : undefined),
		hasDynamicDefaultValue: field.hasDefaultValue === true && field.hasDynamicDefaultValue === true,
		withLocales:
			field.withLocales != null
				? (locales) => optional(field.withLocales!(locales) as TField)
				: undefined,
	};
}

/**
 * Throws for fields with a function, or `"today"`, as default: the browser fills in the value of a new entry, and the api
 * only accepts it if its own default is the same.
 */
export function readOnly<TField extends Field>(
	field: TField,
): TField & { readonly readOnly: true } {
	if (field.hasDynamicDefaultValue === true) {
		throw new Error(
			`The read-only field "${field.label}" must not have a function, or "today", as default value.`,
		);
	}

	return {
		...field,
		readOnly: true,
		withLocales:
			field.withLocales != null
				? (locales: ReadonlyArray<string>) => readOnly(field.withLocales!(locales))
				: undefined,
	};
}

export type TextField = Field<"text", v.GenericSchema<string>>;

export function text(params: DefaultValueParams<string> & FieldParams<string>): TextField {
	const { label, description, validation, defaultValue } = params;

	return {
		kind: "text",
		label,
		description,
		schema: refine(v.pipe(v.string(), v.trim()), validation),
		...createDefault(defaultValue, ""),
	};
}

export type TextareaField = Field<"textarea", v.GenericSchema<string>>;

export function textarea(params: DefaultValueParams<string> & FieldParams<string>): TextareaField {
	const { label, description, validation, defaultValue } = params;

	return {
		kind: "textarea",
		label,
		description,
		schema: refine(v.pipe(v.string(), v.trim()), validation),
		...createDefault(defaultValue, ""),
	};
}

export interface UrlField extends Field<"url", v.GenericSchema<string>> {
	readonly allowRelative: boolean;
}

/** `v.url()` accepts any scheme, but sites use the value as a link, where e.g. `javascript:` would run a script. */
const AbsoluteUrlSchema = v.pipe(
	v.string(),
	v.trim(),
	v.url(),
	v.check(
		(value) => !URL.canParse(value) || isSafeHref(value),
		createMessage({ code: "url" }, "Must be an http(s), mailto, or tel url."),
	),
);

const LinkSchema = v.pipe(
	v.string(),
	v.trim(),
	v.check(
		isSafeHref,
		createMessage({ code: "link" }, "Must be an http(s), mailto, tel, or relative url."),
	),
);

export function url(
	params: DefaultValueParams<string> &
		FieldParams<string> & {
			/** Also accept links to the site itself, i.e. paths like `/about`, and fragments like `#contact`. */
			allowRelative?: boolean;
		},
): UrlField {
	const { label, description, validation, defaultValue, allowRelative = false } = params;

	return {
		kind: "url",
		label,
		description,
		allowRelative,
		schema: refine(allowRelative ? LinkSchema : AbsoluteUrlSchema, validation),
		...createDefault(defaultValue, ""),
	};
}

export type EmailField = Field<"email", v.GenericSchema<string>>;

export function email(params: DefaultValueParams<string> & FieldParams<string>): EmailField {
	const { label, description, validation, defaultValue } = params;

	return {
		kind: "email",
		label,
		description,
		schema: refine(v.pipe(v.string(), v.trim(), v.email()), validation),
		...createDefault(defaultValue, ""),
	};
}

export interface NumberField extends Field<"number", v.GenericSchema<number>> {
	readonly integer: boolean;
}

export function number(
	params: DefaultValueParams<number> & FieldParams<number> & { integer?: boolean },
): NumberField {
	const { label, description, validation, defaultValue, integer = false } = params;

	return {
		kind: "number",
		label,
		description,
		integer,
		schema: refine(integer ? v.pipe(v.number(), v.integer()) : v.number(), validation),
		...createDefault(defaultValue, 0),
	};
}

export type BooleanField = Field<"boolean", v.GenericSchema<boolean>>;

export function boolean(
	params: Omit<FieldParams<boolean>, "validation"> & DefaultValueParams<boolean>,
): BooleanField {
	const { label, description, defaultValue } = params;

	return {
		kind: "boolean",
		label,
		description,
		schema: v.boolean(),
		...createDefault(defaultValue, false),
	};
}

/** Stored as an iso date string, i.e. `yyyy-mm-dd`, which sorts lexicographically. */
export type DateField = Field<"date", v.GenericSchema<string>>;

/** In the local timezone, i.e. the one of the editor. */
function getToday(): string {
	const now = new Date();

	return [
		String(now.getFullYear()).padStart(4, "0"),
		String(now.getMonth() + 1).padStart(2, "0"),
		String(now.getDate()).padStart(2, "0"),
	].join("-");
}

export function date(
	params: FieldParams<string> & {
		/** An iso date, or the current day in the timezone of the editor. */
		defaultValue?: DefaultValue<string> | "today";
	},
): DateField {
	const { label, description, validation, defaultValue } = params;

	return {
		kind: "date",
		label,
		description,
		schema: refine(v.pipe(v.string(), v.isoDate()), validation),
		...createDefault(defaultValue === "today" ? getToday : defaultValue, ""),
	};
}

/** Stored as an iso timestamp string, which sorts lexicographically when all values use the same timezone offset. */
export type DateTimeField = Field<"datetime", v.GenericSchema<string>>;

export function datetime(params: DefaultValueParams<string> & FieldParams<string>): DateTimeField {
	const { label, description, validation, defaultValue } = params;

	return {
		kind: "datetime",
		label,
		description,
		schema: refine(v.pipe(v.string(), v.isoTimestamp()), validation),
		...createDefault(defaultValue, ""),
	};
}

export interface SelectOption<TValue extends string> {
	readonly value: TValue;
	readonly label: string;
}

export interface SelectField<TValue extends string = string> extends Field<
	"select",
	v.GenericSchema<TValue>
> {
	readonly options: ReadonlyArray<SelectOption<TValue>>;
}

export function select<const TValue extends string>(params: {
	label: string;
	description?: string;
	options: ReadonlyArray<SelectOption<TValue>>;
	/** Without one, nothing is selected at first. */
	defaultValue?: DefaultValue<NoInfer<TValue>>;
}): SelectField<TValue> {
	const { label, description, options, defaultValue } = params;

	return {
		kind: "select",
		label,
		description,
		options,
		schema: v.picklist(options.map((option) => option.value)),
		...createDefault<TValue>(defaultValue, "" as TValue),
	};
}

export interface MultiSelectField<TValue extends string = string> extends Field<
	"multiSelect",
	v.GenericSchema<Array<TValue>>
> {
	readonly options: ReadonlyArray<SelectOption<TValue>>;
}

export function multiSelect<const TValue extends string>(params: {
	label: string;
	description?: string;
	options: ReadonlyArray<SelectOption<TValue>>;
	defaultValue?: DefaultValue<ReadonlyArray<NoInfer<TValue>>>;
}): MultiSelectField<TValue> {
	const { label, description, options, defaultValue } = params;

	return {
		kind: "multiSelect",
		label,
		description,
		options,
		schema: v.pipe(
			v.array(v.picklist(options.map((option) => option.value))),
			v.check(
				(values) => new Set(values).size === values.length,
				createMessage({ code: "duplicates" }, "Must not contain duplicates."),
			),
		),
		...createDefault<Array<TValue>>(defaultValue as DefaultValue<Array<TValue>> | undefined, []),
	};
}

/** Stores the id of an entry in another collection. The collection is referenced by its name in the cms config. */
export interface ReferenceField extends Field<"reference", v.GenericSchema<string>> {
	readonly collection: string;
}

export function reference(params: {
	label: string;
	description?: string;
	collection: string;
}): ReferenceField {
	const { label, description, collection } = params;

	return {
		kind: "reference",
		label,
		description,
		collection,
		schema: EntryIdSchema,
		defaultValue: () => "",
	};
}

/**
 * Stores the id of an entry in the media collection - like a reference, but edited with a media picker, and rendered as
 * an image.
 */
export interface ImageField extends Field<"image", v.GenericSchema<string>> {
	readonly collection: string;
}

export function image(params: {
	label: string;
	description?: string;
	collection?: string;
}): ImageField {
	const { label, description, collection = "media" } = params;

	return {
		kind: "image",
		label,
		description,
		collection,
		schema: EntryIdSchema,
		defaultValue: () => "",
	};
}

/** References and images both point to entries of another collection. */
export function isReferenceField(field: Field): field is ImageField | ReferenceField {
	return field.kind === "reference" || field.kind === "image";
}

export interface ObjectField<TFields extends Fields = Fields> extends Field<
	"object",
	FieldsSchema<TFields>
> {
	/** Only exists in types. */
	readonly "~localized"?: InferLocalizedFields<TFields>;
	readonly fields: TFields;
}

export function object<const TFields extends Fields>(params: {
	label: string;
	description?: string;
	fields: TFields;
}): ObjectField<TFields> {
	const { label, description, fields } = params;

	return {
		kind: "object",
		label,
		description,
		fields,
		schema: createFieldsSchema(fields),
		defaultValue: () => createDefaultValue(fields),
		hasDynamicDefaultValue: Object.values(fields).some(
			(field) => field.hasDynamicDefaultValue === true,
		),
		withLocales: hasTranslations(fields)
			? (locales) => object({ ...params, fields: withLocales(fields, locales) })
			: undefined,
	};
}

export interface ArrayField<TItem extends Field = Field> extends Field<
	"array",
	v.GenericSchema<Array<v.InferOutput<TItem["schema"]>>>
> {
	/** Only exists in types. */
	readonly "~localized"?: Array<LocalizedValue<TItem>>;
	readonly item: TItem;
}

export function array<TItem extends Field>(
	item: TItem,
	params: FieldParams<Array<v.InferOutput<TItem["schema"]>>>,
): ArrayField<TItem> {
	const { label, description, validation } = params;

	return {
		kind: "array",
		label,
		description,
		item,
		schema: refine(
			v.array(item.schema as v.GenericSchema<unknown, v.InferOutput<TItem["schema"]>>),
			validation,
		),
		defaultValue: () => [],
		withLocales:
			item.withLocales != null
				? (locales) => array(item.withLocales!(locales) as TItem, params)
				: undefined,
	};
}

/** A named group of fields, used as a section of a `blocks` field, or as a custom node in a `richText` field. */
export interface Block<TFields extends Fields = Fields> {
	/** Only exists in types. */
	readonly "~localized"?: InferLocalizedFields<TFields>;
	readonly label: string;
	readonly fields: TFields;
	readonly translatedFields?: undefined;
	/** All fields, in the shape they are stored in, see `TranslatedBlock`. */
	readonly storedFields: Fields;
	readonly schema: FieldsSchema<TFields>;
	readonly defaultValue: () => InferFields<TFields>;
}

/**
 * A block with fields which are translated, for `blocks` fields which are not translated themselves: the blocks, and
 * their order, are the same in all languages. Stored like entries, i.e. with `translations`, by locale.
 */
export interface TranslatedBlock<
	TFields extends Fields = Fields,
	TTranslatedFields extends Fields = Fields,
> {
	/** Only exists in types. */
	readonly "~localized"?: Simplify<InferLocalizedFields<TFields> & InferFields<TTranslatedFields>>;
	readonly label: string;
	readonly fields: TFields;
	readonly translatedFields: TTranslatedFields;
	readonly storedFields: Fields;
	readonly schema: v.GenericSchema<unknown, TranslatedData<TFields, TTranslatedFields>>;
	readonly defaultValue: () => TranslatedData<TFields, TTranslatedFields>;
}

/** Fields of an entry, or block, some of which are translated, as stored. */
export type TranslatedData<
	TFields extends Fields,
	TTranslatedFields extends Fields,
> = InferFields<TFields> & {
	translations: Partial<Record<string, InferFields<TTranslatedFields>>>;
};

export const translationsKey = "translations";

/** Nests translated fields by locale, next to all others. */
export function createStoredFields(
	fields: Fields,
	translatedFields: Fields,
	locales: ReadonlyArray<string>,
): Fields {
	const translation = object({ label: "Translation", fields: translatedFields });

	return {
		...withLocales(fields, locales),
		[translationsKey]: object({
			label: "Translations",
			fields: Object.fromEntries(locales.map((locale) => [locale, optional(translation)])),
		}),
	};
}

export function block<
	const TFields extends Fields,
	const TTranslatedFields extends Fields,
>(params: {
	label: string;
	/** Stored once, for all languages. */
	fields: TFields;
	/** Stored for each language. */
	translatedFields: TTranslatedFields;
}): TranslatedBlock<TFields, TTranslatedFields>;
export function block<const TFields extends Fields>(params: {
	label: string;
	fields: TFields;
}): Block<TFields>;
export function block(params: {
	label: string;
	fields: Fields;
	translatedFields?: Fields;
}): Block | TranslatedBlock {
	const { label, fields, translatedFields } = params;

	return translatedFields != null
		? createTranslatedBlock({ label, fields, translatedFields }, [])
		: {
				label,
				fields,
				storedFields: fields,
				schema: createFieldsSchema(fields),
				defaultValue: () => createDefaultValue(fields),
			};
}

function createTranslatedBlock(
	params: { label: string; fields: Fields; translatedFields: Fields },
	locales: ReadonlyArray<string>,
): TranslatedBlock {
	const { label, fields, translatedFields } = params;
	const storedFields = createStoredFields(fields, translatedFields, locales);

	return {
		label,
		fields: withLocales(fields, locales),
		translatedFields,
		storedFields,
		schema: createFieldsSchema(storedFields) as unknown as TranslatedBlock["schema"],
		defaultValue: () => {
			return { ...createDefaultValue(fields), [translationsKey]: {} };
		},
	};
}

export type Blocks = Readonly<Record<string, Block | TranslatedBlock>>;

export type BlocksValue<TBlocks extends Blocks> = Array<
	{
		[K in keyof TBlocks & string]: {
			/** Stays the same when the section is moved, or edited. Unique in the entry. */
			id: string;
			type: K;
			data: v.InferOutput<TBlocks[K]["schema"]>;
		};
	}[keyof TBlocks & string]
>;

export type LocalizedBlocksValue<TBlocks extends Blocks> = Array<
	{
		[K in keyof TBlocks & string]: {
			/** Stays the same when the section is moved, or edited. Unique in the entry. */
			id: string;
			type: K;
			data: NonNullable<TBlocks[K]["~localized"]>;
		};
	}[keyof TBlocks & string]
>;

/** An ordered list of sections, each of which is one of the given blocks, e.g. for page builders. */
export interface BlocksField<TBlocks extends Blocks = Blocks> extends Field<
	"blocks",
	v.GenericSchema<BlocksValue<TBlocks>>
> {
	/** Only exists in types. */
	readonly "~localized"?: LocalizedBlocksValue<TBlocks>;
	readonly blocks: TBlocks;
}

/** Sections of any blocks, whose data cannot be read without checking it. */
type UnknownBlocksValue = Array<{ id: string; type: string; data: unknown }>;

/**
 * While typescript infers the type of e.g. `v.minLength(1)`, it does not know the blocks yet, and uses `never` for them.
 * Callbacks which read the data of sections must therefore annotate their parameter, see `BlocksValue`.
 */
type BlocksValidation<TBlocks extends Blocks> = [TBlocks] extends [never]
	? v.GenericPipeItem<UnknownBlocksValue, UnknownBlocksValue>
	: | v.GenericMetadata<UnknownBlocksValue>
		| v.GenericPipeItem<BlocksValue<TBlocks>, BlocksValue<TBlocks>>
		| v.GenericValidation<UnknownBlocksValue, UnknownBlocksValue>;

function createBlocksField<const TBlocks extends Blocks>(
	params: Omit<FieldParams<BlocksValue<TBlocks>>, "validation"> & {
		/** Additional valibot actions, e.g. `v.minLength(1)`, applied after the field's own validation. */
		validation?: ReadonlyArray<BlocksValidation<TBlocks>>;
		blocks: TBlocks;
	},
): BlocksField<TBlocks> {
	const { label, description, validation, blocks } = params;

	const options = Object.entries(blocks).map(([type, block]) =>
		/** Files written by hand may leave out ids, which are added when reading, see `addSectionIds`. */
		v.object({ id: v.optional(v.string()), type: v.literal(type), data: block.schema }),
	);

	return {
		kind: "blocks",
		label,
		description,
		blocks,
		schema: refine(
			// oxlint-disable-next-line typescript/no-explicit-any
			v.array(v.variant("type", options as Array<any>)) as v.GenericSchema<
				unknown,
				BlocksValue<TBlocks>
			>,
			/** Validations of unknown sections do not change them. */
			validation as FieldParams<BlocksValue<TBlocks>>["validation"],
		),
		defaultValue: () => [],
		withLocales: Object.values(blocks).some(
			(block) => block.translatedFields != null || hasTranslations(block.fields),
		)
			? (locales) => {
					return createBlocksField({
						...params,
						blocks: Object.fromEntries(
							Object.entries(blocks).map(([type, item]) => [
								type,
								item.translatedFields != null
									? createTranslatedBlock(item, locales)
									: block({ label: item.label, fields: withLocales(item.fields, locales) }),
							]),
						) as unknown as TBlocks,
					});
				}
			: undefined,
	};
}

export { createBlocksField as blocks };

export function createFieldsSchema<TFields extends Fields>(fields: TFields): FieldsSchema<TFields> {
	const entries = Object.fromEntries(
		Object.entries(fields).map(([name, field]) => [name, field.schema]),
	);

	return v.object(entries) as FieldsSchema<TFields>;
}

export function createDefaultValue<TFields extends Fields>(fields: TFields): InferFields<TFields> {
	const value: Record<string, unknown> = {};

	for (const [name, field] of Object.entries(fields)) {
		const defaultValue = field.defaultValue();

		if (defaultValue !== undefined) {
			value[name] = defaultValue;
		}
	}

	return value as InferFields<TFields>;
}
