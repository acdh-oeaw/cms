import * as v from "valibot";

import {
	type BlocksField,
	EntryIdSchema,
	type Fields,
	type FieldsSchema,
	type InferFields,
	type InferLocalizedFields,
	type TranslatedData,
	createDefaultValue,
	createFieldsSchema,
	createStoredFields,
	hasTranslations,
	isReferenceField,
	refine,
	translationsKey,
	withLocales,
} from "./fields.ts";
import { forEachField } from "./field-tree.ts";
import { createMessage } from "./messages.ts";
import type { RichTextField } from "./rich-text.ts";
import { mediaCollectionName } from "../shared/media-collection-name.ts";
import { findMissingBlockTranslations } from "./translate-blocks.ts";

/** Augmented by apps, so that `preview` knows the names of the locales, since it is defined before the config is. */
// oxlint-disable-next-line typescript/no-empty-interface
export interface Register {}

/** Any string, unless an app registers its own, see `Register`. */
export type RegisteredLocale = Register extends { locale: infer TLocale extends string }
	? TLocale
	: string;

export interface PreviewEntry<TFields extends Fields> {
	id: string;
	data: InferFields<TFields>;
	/** Set if the config has `locales`: called for each, since the page of an entry without translations exists in all. */
	locale?: RegisteredLocale;
}

export interface TranslatedPreviewEntry<TFields extends Fields, TTranslatedFields extends Fields> {
	id: string;
	data: InferLocalizedFields<TFields> & InferFields<TTranslatedFields>;
	/** Only called for locales the entry is translated to. */
	locale: RegisteredLocale;
}

/** Only exists in types, to infer them from: conditional types would make e.g. `Cms<MyConfig>` not assignable to `Cms`. */
interface Types<TEntry, TShared> {
	/** With the values of all fields in one locale. */
	readonly entry: TEntry;
	/** Without a translation. `never` if there is nothing to translate. */
	readonly untranslated: TShared;
}

interface StoredFields {
	/** All fields, in the shape they are stored in - i.e. translated fields are nested in `translations`, by locale. */
	readonly storedFields: Fields;
	/** What the entry can be translated to. Set by `defineConfig()`, and empty without `translatedFields`. */
	readonly translationLocales: ReadonlyArray<string>;
}

/** Set by `collection()`, and `singleton()`. */
type DerivedKey = "defaultValue" | "idSchema" | "kind" | "schema" | "~types" | keyof StoredFields;

export interface Collection<TFields extends Fields = Fields> extends StoredFields {
	readonly "~types"?: Types<InferFields<TFields>, never>;
	readonly kind: "collection";
	readonly label: string;
	/** Directory in the content repository which holds one `<id>/index.json` per entry. */
	readonly path: string;
	/** Field the admin ui derives the id of a new entry from. */
	readonly slug: { readonly from: keyof TFields & string };
	/**
	 * Additional valibot actions for the ids of new entries, e.g. to reserve ids which clash with other routes. Existing
	 * entries are not checked, so that they stay editable when the rules change.
	 */
	readonly id?: { readonly validation?: ReadonlyArray<v.GenericPipeItem<string, string>> };
	readonly sort?: { readonly field: keyof TFields & string; readonly direction: "asc" | "desc" };
	/**
	 * The field an entry mostly consists of: rich text, or blocks. The editor shows it in the main area, below the field the
	 * id is derived from, and all other fields at the side.
	 */
	readonly contentField?: keyof TFields & string;
	readonly fields: TFields;
	readonly schema: FieldsSchema<TFields>;
	/** Validates the id of a new entry: `EntryIdSchema`, and the collection's own `id.validation`. */
	readonly idSchema: v.GenericSchema<string>;
	readonly defaultValue: () => InferFields<TFields>;
	/** Public url of an entry, used for previews and links from the admin ui. */
	readonly preview?: (entry: PreviewEntry<TFields>) => string;
}

/** A collection with fields which are translated, i.e. stored for each locale. */
export interface TranslatedCollection<
	TFields extends Fields = Fields,
	TTranslatedFields extends Fields = Fields,
> extends Omit<
	Collection<TFields>,
	"contentField" | "defaultValue" | "preview" | "schema" | "slug" | "sort" | "~types"
> {
	readonly "~types"?: Types<
		InferLocalizedFields<TFields> & InferFields<TTranslatedFields>,
		InferFields<TFields>
	>;
	readonly slug: { readonly from: keyof (TFields & TTranslatedFields) & string };
	readonly sort?: {
		readonly field: keyof (TFields & TTranslatedFields) & string;
		readonly direction: "asc" | "desc";
	};
	/** See `Collection["contentField"]`. */
	readonly contentField?: keyof (TFields & TTranslatedFields) & string;
	/** Validated as a whole: an entry either is translated to a locale, with all required fields, or it is not. */
	readonly translatedFields: TTranslatedFields;
	readonly schema: v.GenericSchema<unknown, TranslatedData<TFields, TTranslatedFields>>;
	readonly defaultValue: () => TranslatedData<TFields, TTranslatedFields>;
	readonly preview?: (entry: TranslatedPreviewEntry<TFields, TTranslatedFields>) => string;
}

/** An entry is translated as a whole, so the blocks in it need the same translations. */
function createEntrySchema(storedFields: Fields): v.GenericSchema {
	const schema: v.GenericSchema = createFieldsSchema(storedFields);

	if (!hasTranslations(storedFields)) {
		return schema;
	}

	return v.pipe(
		schema,
		v.rawCheck(({ dataset, addIssue }) => {
			if (!dataset.typed) {
				return;
			}

			for (const path of findMissingBlockTranslations(storedFields, dataset.value)) {
				let input: unknown = dataset.value;

				addIssue({
					message: createMessage({ code: "not-translated" }, "This section is not translated yet."),
					path: path.map((key) => {
						const item = { type: "unknown", origin: "value", input, key, value: undefined };
						input = (input as Record<string, unknown> | undefined)?.[key];

						return item as v.UnknownPathItem;
					}) as [v.UnknownPathItem, ...Array<v.UnknownPathItem>],
				});
			}
		}),
	);
}

/** What is derived from an entry's fields. The locales are only known once the config is defined. */
function deriveFromFields(
	fields: Fields,
	translatedFields: Fields | undefined,
	locales: ReadonlyArray<string>,
): StoredFields & { fields: Fields; schema: v.GenericSchema; defaultValue: () => unknown } {
	if (translatedFields == null) {
		return {
			fields,
			storedFields: fields,
			translationLocales: [],
			schema: createFieldsSchema(fields),
			defaultValue: () => createDefaultValue(fields),
		};
	}

	const storedFields = createStoredFields(fields, translatedFields, locales);

	return {
		storedFields,
		translationLocales: locales,
		fields: withLocales(fields, locales),
		schema: createEntrySchema(storedFields),
		/** Starts with a translation to the first locale, since an entry without any is not shown anywhere. */
		defaultValue: () => {
			return {
				...createDefaultValue(fields),
				[translationsKey]: Object.fromEntries(
					locales.slice(0, 1).map((locale) => [locale, createDefaultValue(translatedFields)]),
				),
			};
		},
	};
}

export function collection<const TFields extends Fields, const TTranslatedFields extends Fields>(
	config: Omit<TranslatedCollection<TFields, TTranslatedFields>, DerivedKey>,
): TranslatedCollection<TFields, TTranslatedFields>;
export function collection<const TFields extends Fields>(
	config: Omit<Collection<TFields>, DerivedKey>,
): Collection<TFields>;
export function collection(
	config: Omit<AnyCollection, DerivedKey> & Pick<Collection, "id">,
): AnyCollection {
	return {
		...config,
		...deriveFromFields(config.fields, config.translatedFields, []),
		kind: "collection",
		idSchema: refine(EntryIdSchema, config.id?.validation),
	};
}

export interface Singleton<TFields extends Fields = Fields> extends StoredFields {
	readonly "~types"?: Types<InferFields<TFields>, never>;
	readonly kind: "singleton";
	readonly label: string;
	/** Directory in the content repository which holds the singleton's `index.json`. */
	readonly path: string;
	/**
	 * The field the singleton mostly consists of: rich text, or blocks. The editor shows it in the main area, and all other
	 * fields at the side.
	 */
	readonly contentField?: keyof TFields & string;
	readonly fields: TFields;
	readonly schema: FieldsSchema<TFields>;
	readonly defaultValue: () => InferFields<TFields>;
	readonly preview?: (entry: Omit<PreviewEntry<TFields>, "id">) => string;
}

/** A singleton with fields which are translated, i.e. stored for each locale. */
export interface TranslatedSingleton<
	TFields extends Fields = Fields,
	TTranslatedFields extends Fields = Fields,
> extends Omit<
	Singleton<TFields>,
	"contentField" | "defaultValue" | "fields" | "preview" | "schema" | "~types"
> {
	readonly "~types"?: Types<
		InferLocalizedFields<TFields> & InferFields<TTranslatedFields>,
		InferFields<TFields>
	>;
	/** See `Singleton["contentField"]`. */
	readonly contentField?: keyof (TFields & TTranslatedFields) & string;
	/** Fields which are the same in all locales, if there are any. */
	readonly fields: TFields;
	readonly translatedFields: TTranslatedFields;
	readonly schema: v.GenericSchema<unknown, TranslatedData<TFields, TTranslatedFields>>;
	readonly defaultValue: () => TranslatedData<TFields, TTranslatedFields>;
	readonly preview?: (
		entry: Omit<TranslatedPreviewEntry<TFields, TTranslatedFields>, "id">,
	) => string;
}

export function singleton<const TFields extends Fields, const TTranslatedFields extends Fields>(
	config: Omit<TranslatedSingleton<TFields, TTranslatedFields>, DerivedKey>,
): TranslatedSingleton<TFields, TTranslatedFields>;
export function singleton<const TFields extends Fields>(
	config: Omit<Singleton<TFields>, DerivedKey>,
): Singleton<TFields>;
export function singleton(config: Omit<AnySingleton, DerivedKey>): AnySingleton {
	return {
		...config,
		...deriveFromFields(config.fields, config.translatedFields, []),
		kind: "singleton",
	};
}

/**
 * Structural supertypes of `Collection` and `Singleton`: their schemas are invariant in the field types, so e.g. a
 * `Collection<{ title: TextField }>` is not assignable to `Collection<Fields>`.
 */
export interface AnyCollection extends StoredFields {
	readonly "~types"?: Types<unknown, unknown>;
	readonly kind: "collection";
	readonly label: string;
	readonly path: string;
	readonly slug: { readonly from: string };
	readonly sort?: { readonly field: string; readonly direction: "asc" | "desc" };
	readonly contentField?: string;
	readonly fields: Fields;
	readonly translatedFields?: Fields;
	readonly schema: v.GenericSchema;
	readonly idSchema: v.GenericSchema<string>;
	readonly defaultValue: () => unknown;
	/** `data` is typed as `never`, so that every collection's `preview` is assignable - pass validated data only. */
	readonly preview?: (entry: { id: string; data: never; locale: never }) => string;
}

export interface AnySingleton extends StoredFields {
	readonly "~types"?: Types<unknown, unknown>;
	readonly kind: "singleton";
	readonly label: string;
	readonly path: string;
	readonly contentField?: string;
	readonly fields: Fields;
	readonly translatedFields?: Fields;
	readonly schema: v.GenericSchema;
	readonly defaultValue: () => unknown;
	/** See `AnyCollection["preview"]`. */
	readonly preview?: (entry: { data: never; locale: never }) => string;
}

export type CommitAction =
	| "approve"
	/** Someone commented on an entry, or changed a comment. The label is the id of the entry. */
	| "comment"
	| "create"
	| "delete"
	| "draft"
	| "publish"
	| "request-changes"
	| "request-review"
	| "upload"
	| "withdraw-review";

export type CommitMessage = (params: {
	action: CommitAction;
	/** A short, human-readable name of what changed, e.g. `news "My post"`, or a filename. */
	label: string;
}) => string;

export const defaultCommitMessage: CommitMessage = ({ action, label }) =>
	`content: ${action} ${label}`;

export interface LocaleOptions {
	/** Shown in the admin ui, e.g. `Deutsch`. */
	readonly label: string;
	/** The language tag, for the inputs in the admin ui. Only needed if the name of the locale is not one, e.g. `english`. */
	readonly lang?: string;
}

/** By name, which is up to the app, e.g. `de-AT`, or `de`. Names which are language tags are also used for sorting. */
export type Locales = Readonly<Record<string, LocaleOptions>>;

export interface Config<
	TCollections extends Readonly<Record<string, AnyCollection>> = Readonly<
		Record<string, AnyCollection>
	>,
	TSingletons extends Readonly<Record<string, AnySingleton>> = Readonly<
		Record<string, AnySingleton>
	>,
	TLocales extends Locales = Locales,
	TLocaleName extends string = keyof TLocales & string,
> {
	/** Only exists in types, to infer it from: `keyof` would make e.g. `Cms<MyConfig>` not assignable to `Cms`. */
	readonly "~locale"?: TLocaleName;
	readonly collections: TCollections;
	readonly singletons: TSingletons;
	/** What content can be translated to. Empty for a site in a single language. */
	readonly locales: TLocales;
	readonly commitMessage: CommitMessage;
	/**
	 * Where the site has its previews, e.g. `/preview` for `/preview/news/hello`. Only needed if the public pages are
	 * prerendered, and cannot be rendered with drafts themselves. The site must have these pages.
	 */
	readonly previewPath?: string;
}

export type LocaleName<TConfig extends Config> = keyof TConfig["locales"] & string;

/** What an entry can be translated to. Like `LocaleName`, but for values which are returned. */
export type EntryLocale<TConfig extends Config> = NonNullable<TConfig["~locale"]>;

export type CollectionName<TConfig extends Config> = keyof TConfig["collections"] & string;

export type SingletonName<TConfig extends Config> = keyof TConfig["singletons"] & string;

/** The data of an entry - with the translated fields in one locale, i.e. as returned by a reader with a locale. */
export type InferEntry<T extends { "~types"?: Types<unknown, unknown> }> = NonNullable<
	T["~types"]
>["entry"];

/** The data of an entry which is not translated to a locale, i.e. without translated fields. */
export type InferUntranslatedEntry<T extends { "~types"?: Types<unknown, unknown> }> = NonNullable<
	T["~types"]
>["untranslated"];

/** The data of an entry as stored, i.e. with the `translations` to all locales. */
export type InferStoredEntry<T extends { schema: v.GenericSchema }> = v.InferOutput<T["schema"]>;

/** Locales are part of dot paths, e.g. `translations.de-AT.title`. */
const localePattern = /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/i;

const previewPathPattern = /^(?:\/[a-z0-9]+(?:[_-][a-z0-9]+)*)+$/i;

const pathPattern = /^content(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/;

/**
 * Checks what the types cannot: that paths are unique and do not overlap - so every file in the content repository
 * belongs to at most one collection or singleton - and that references point to existing collections. Also completes
 * collections, and singletons, with translated fields, which depend on the locales.
 */
export function defineConfig<
	const TCollections extends Readonly<Record<string, AnyCollection>>,
	/** No singletons, rather than any singleton - so that `reader.singleton()` only accepts configured names. */
	// oxlint-disable-next-line typescript/no-generated-empty-object-type
	const TSingletons extends Readonly<Record<string, AnySingleton>> = Record<never, AnySingleton>,
	// oxlint-disable-next-line typescript/no-generated-empty-object-type
	const TLocales extends Locales = Record<never, LocaleOptions>,
>(config: {
	collections: TCollections;
	singletons?: TSingletons;
	/** What content can be translated to, see `translatedFields`. The first one is the default for new entries. */
	locales?: TLocales & Readonly<Record<Exclude<keyof TLocales, RegisteredLocale>, never>>;
	commitMessage?: CommitMessage;
	/**
	 * Where the site has its previews, e.g. `/preview` for `/preview/news/hello`. Only needed if the public pages are
	 * prerendered, and cannot be rendered with drafts themselves. The site must have these pages.
	 */
	previewPath?: string;
}): Config<TCollections, TSingletons, TLocales> {
	const { locales = {} as TLocales, commitMessage = defaultCommitMessage, previewPath } = config;

	if (previewPath != null) {
		if (!previewPathPattern.test(previewPath)) {
			throw new Error(
				`\`previewPath\` "${previewPath}" must be a path like "/preview", without a slash at the end.`,
			);
		}

		if (/^\/(?:admin|api|media)(?:\/|$)/.test(previewPath)) {
			throw new Error(`\`previewPath\` "${previewPath}" is used by the cms itself.`);
		}
	}

	const localeNames = Object.keys(locales);

	for (const locale of localeNames) {
		if (!localePattern.test(locale)) {
			throw new Error(
				`Locale "${locale}" must only contain letters, digits, and single hyphens, or underscores.`,
			);
		}
	}

	const collections = completeAll(config.collections, localeNames);
	const singletons = completeAll(config.singletons ?? ({} as TSingletons), localeNames);

	const paths: Array<[name: string, path: string]> = [];

	for (const [name, item] of [...Object.entries(collections), ...Object.entries(singletons)]) {
		if (!pathPattern.test(item.path)) {
			throw new Error(
				`Path "${item.path}" of "${name}" must be a lowercase directory below "content/".`,
			);
		}

		for (const [otherName, otherPath] of paths) {
			if (
				item.path === otherPath ||
				item.path.startsWith(`${otherPath}/`) ||
				otherPath.startsWith(`${item.path}/`)
			) {
				throw new Error(
					`Path "${item.path}" of "${name}" overlaps with path "${otherPath}" of "${otherName}".`,
				);
			}
		}

		paths.push([name, item.path]);

		checkContentField(name, item);

		forEachField(item.storedFields, (field, fieldPath) => {
			if (field.kind === "richText") {
				for (const target of (field as RichTextField).linkCollections) {
					if (!Object.hasOwn(collections, target)) {
						throw new Error(
							`Field "${name}.${fieldPath}" links to unknown collection "${target}".`,
						);
					}

					/** Files have a url without it. */
					if (collections[target]!.preview == null && target !== mediaCollectionName) {
						throw new Error(
							`Field "${name}.${fieldPath}" links to collection "${target}", which needs a \`preview\` for the path of its entries.`,
						);
					}
				}
			}

			if (isReferenceField(field)) {
				const target = field.collection;

				if (!Object.hasOwn(collections, target)) {
					throw new Error(
						`Field "${name}.${fieldPath}" references unknown collection "${target}".`,
					);
				}
			}
		});
	}

	return {
		collections,
		singletons,
		locales,
		commitMessage,
		...(previewPath != null && { previewPath }),
	};
}

function completeAll<T extends Readonly<Record<string, AnyCollection | AnySingleton>>>(
	items: T,
	locales: ReadonlyArray<string>,
): T {
	return Object.fromEntries(
		Object.entries(items).map(([name, item]) => {
			const { fields, translatedFields } = item;

			if (hasTranslations(translatedFields ?? {})) {
				throw new Error(
					`Translated fields of "${name}" must not have blocks with translated fields of their own.`,
				);
			}

			if (translatedFields == null) {
				/** The entry's own translations tell which languages there are. */
				if (hasTranslations(fields)) {
					throw new Error(
						`"${name}" has blocks with translated fields, so it needs \`translatedFields\` too, which may be empty.`,
					);
				}

				return [name, item];
			}

			if (locales.length === 0) {
				throw new Error(`"${name}" has translated fields, but the config has no \`locales\`.`);
			}

			for (const fieldName of [...Object.keys(translatedFields), translationsKey]) {
				if (Object.hasOwn(fields, fieldName)) {
					throw new Error(
						fieldName === translationsKey
							? `Field "${name}.${fieldName}" clashes with the key translations are stored with.`
							: `Field "${name}.${fieldName}" must either be translated or not.`,
					);
				}
			}

			checkBlocks(name, fields);

			return [name, { ...item, ...deriveFromFields(fields, translatedFields, locales) }];
		}),
	) as T;
}

function checkContentField(name: string, item: AnyCollection | AnySingleton): void {
	const { contentField, fields, translatedFields } = item;

	if (contentField == null) {
		return;
	}

	const field = { ...fields, ...translatedFields }[contentField];

	if (field?.kind !== "richText" && field?.kind !== "blocks") {
		throw new Error(
			`\`contentField\` "${contentField}" of "${name}" must be the name of a rich text, or blocks field.`,
		);
	}
}

/** The same rules as for the fields of an entry. */
function checkBlocks(name: string, fields: Fields): void {
	forEachField(fields, (field, path) => {
		if (field.kind !== "blocks") {
			return;
		}

		for (const [type, block] of Object.entries((field as BlocksField).blocks)) {
			if (block.translatedFields == null) {
				continue;
			}

			if (hasTranslations(block.translatedFields)) {
				throw new Error(
					`Translated fields of "${name}.${path}<${type}>" must not have blocks with translated fields of their own.`,
				);
			}

			for (const fieldName of [...Object.keys(block.translatedFields), translationsKey]) {
				if (Object.hasOwn(block.fields, fieldName)) {
					throw new Error(
						`Field "${name}.${path}<${type}>.${fieldName}" clashes with a translated field, or the key translations are stored with.`,
					);
				}
			}
		}
	});
}
