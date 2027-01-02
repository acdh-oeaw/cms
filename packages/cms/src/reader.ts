import { TaggedError } from "better-result";
import * as v from "valibot";

import { cacheTags } from "./cache.ts";
import {
	type MediaEntryData,
	getMediaUrl as getMediaFileUrl,
	mediaCollectionName,
} from "./shared/media-collection.ts";
import type {
	AnyCollection,
	AnySingleton,
	CollectionName,
	Config,
	EntryLocale,
	InferEntry,
	InferStoredEntry,
	InferUntranslatedEntry,
	LocaleName,
	SingletonName,
} from "./schema/config.ts";
import { EntryIdSchema } from "./schema/fields.ts";
import { getPreviewData } from "./schema/incomplete.ts";
import { addSectionIds } from "./schema/section-ids.ts";
import { resolveEntryLinks } from "./schema/resolve-links.ts";
import {
	getEntryLocales,
	getEntryPath,
	getFieldValue,
	getLocales,
	localize,
} from "./schema/translations.ts";
import { type ContentStorage, type Ref, type Revision, resolveRef } from "./storage/types.ts";

type GetMediaUrl = typeof getMediaFileUrl;

export interface Entry<TCollection extends string = string, TData = unknown> {
	collection: TCollection;
	id: string;
	data: TData;
}

export type CollectionEntry<TConfig extends Config, TName extends CollectionName<TConfig>> = Entry<
	TName,
	InferStoredEntry<TConfig["collections"][TName]>
>;

export type SingletonData<
	TConfig extends Config,
	TName extends SingletonName<TConfig>,
> = InferStoredEntry<TConfig["singletons"][TName]>;

interface Localized<TLocale extends string> {
	/** All locales the entry can be shown in, e.g. for links to its translations. */
	locales: Array<TLocale>;
}

/** With the values of all fields in the reader's locale. */
export interface Translated<TData, TLocale extends string = string> extends Localized<TLocale> {
	isTranslated: true;
	data: TData;
}

/** The entry exists, but is not translated to the reader's locale. */
export interface Untranslated<TData, TLocale extends string = string> extends Localized<TLocale> {
	isTranslated: false;
	/** Only has the fields which are not translated. */
	data: TData;
}

export type TranslatedCollectionEntry<
	TConfig extends Config,
	TName extends CollectionName<TConfig>,
> = Translated<InferEntry<TConfig["collections"][TName]>, EntryLocale<TConfig>> & {
	collection: TName;
	id: string;
};

/** Check `isTranslated` to decide between a fallback, and a 404. Always true for collections without translated fields. */
export type LocalizedCollectionEntry<
	TConfig extends Config,
	TName extends CollectionName<TConfig>,
> =
	| TranslatedCollectionEntry<TConfig, TName>
	| (Untranslated<InferUntranslatedEntry<TConfig["collections"][TName]>, EntryLocale<TConfig>> & {
			collection: TName;
			id: string;
	  });

/** See `LocalizedCollectionEntry`. */
export type LocalizedSingleton<TConfig extends Config, TName extends SingletonName<TConfig>> =
	| Translated<InferEntry<TConfig["singletons"][TName]>, EntryLocale<TConfig>>
	| Untranslated<InferUntranslatedEntry<TConfig["singletons"][TName]>, EntryLocale<TConfig>>;

/** Content in the repository does not match the schema, e.g. after a manual edit, or a schema change. */
export class ContentValidationError extends TaggedError("ContentValidationError")<{
	readonly message: string;
	readonly path: string;
	readonly revision: Revision;
}> {}

export interface Reader<TConfig extends Config> {
	/** Returns `undefined` if there is no entry with that id. */
	entry: <TName extends CollectionName<TConfig>>(
		name: TName,
		id: string,
	) => Promise<CollectionEntry<TConfig, TName> | undefined>;
	/** Resolves references: returns the entries in the order of `ids`, skipping ids without an entry. */
	entries: <TName extends CollectionName<TConfig>>(
		name: TName,
		ids: ReadonlyArray<string>,
	) => Promise<Array<CollectionEntry<TConfig, TName>>>;
	/** Returns all entries, ordered by the collection's `sort` option, or by id. */
	list: <TName extends CollectionName<TConfig>>(
		name: TName,
	) => Promise<Array<CollectionEntry<TConfig, TName>>>;
	/** Returns `undefined` if the singleton has not been created yet. */
	singleton: <TName extends SingletonName<TConfig>>(
		name: TName,
	) => Promise<SingletonData<TConfig, TName> | undefined>;
	/**
	 * Replaces links to entries in rich text, see `linkCollections`, with their paths, i.e. their `preview`, or the url of the
	 * file for media. Takes the value of a field, or anything which contains rich text, e.g. all sections of a page. Links to
	 * entries which do not exist become plain text.
	 */
	resolveLinks: <TValue>(value: TValue) => Promise<TValue>;
	/** Reads the same content in one locale, i.e. with plain values for translated fields. */
	withLocale: <TLocale extends LocaleName<TConfig>>(locale: TLocale) => LocalizedReader<TConfig>;
}

/** Like `Reader`, but with the values of translated fields in one locale, instead of the `translations` to all. */
export interface LocalizedReader<TConfig extends Config> {
	/** Returns `undefined` if there is no entry with that id - in any locale. */
	entry: <TName extends CollectionName<TConfig>>(
		name: TName,
		id: string,
	) => Promise<LocalizedCollectionEntry<TConfig, TName> | undefined>;
	/** Resolves references, in the order of `ids`. Skips entries which are not translated, unless asked to include them. */
	entries<TName extends CollectionName<TConfig>>(
		name: TName,
		ids: ReadonlyArray<string>,
		options: { includeUntranslated: true },
	): Promise<Array<LocalizedCollectionEntry<TConfig, TName>>>;
	entries<TName extends CollectionName<TConfig>>(
		name: TName,
		ids: ReadonlyArray<string>,
	): Promise<Array<TranslatedCollectionEntry<TConfig, TName>>>;
	/** Returns all entries, in order. Skips entries which are not translated, unless asked to include them. */
	list<TName extends CollectionName<TConfig>>(
		name: TName,
		options: { includeUntranslated: true },
	): Promise<Array<LocalizedCollectionEntry<TConfig, TName>>>;
	list<TName extends CollectionName<TConfig>>(
		name: TName,
	): Promise<Array<TranslatedCollectionEntry<TConfig, TName>>>;
	/** Unlike with `Reader`, not the data itself. Returns `undefined` if the singleton has not been created yet. */
	singleton: <TName extends SingletonName<TConfig>>(
		name: TName,
	) => Promise<LocalizedSingleton<TConfig, TName> | undefined>;
	/**
	 * Replaces links to entries in rich text, see `linkCollections`, with their paths, i.e. their `preview`, or the url of the
	 * file for media. Takes the value of a field, or anything which contains rich text, e.g. all sections of a page. Links to
	 * entries which do not exist, or are not translated, become plain text.
	 */
	resolveLinks: <TValue>(value: TValue) => Promise<TValue>;
}

/**
 * Reads and validates content from a single, consistent revision: the ref is resolved once, on first read. Create one
 * reader per request, so that a request never mixes content from before and after a publish.
 */
export function createReader<TConfig extends Config>(params: {
	config: TConfig;
	storage: ContentStorage;
	/** Defaults to the published content. */
	ref?: Ref;
	/** Read this revision, instead of the one `ref` points to. */
	revision?: Revision;
	/** Called with the cache tags of every read, before the read, so that a page is tagged even if it 404s. */
	onRead?: (tags: Array<string>) => void;
	/**
	 * Entry directories to read from another revision, e.g. drafts for a preview. Overlaid entries which only exist in
	 * their revision - e.g. new, unpublished entries - are included in lists. Without translations which are incomplete. The
	 * published version is read instead if anything else is.
	 */
	overlays?: ReadonlyArray<{ path: string; revision: Revision }>;
	/** For links to files, see `resolveLinks()`. */
	getMediaUrl?: GetMediaUrl;
}): Reader<TConfig> {
	const {
		config,
		storage,
		ref = storage.publishedRef,
		onRead,
		overlays = [],
		getMediaUrl = getMediaFileUrl,
	} = params;

	const overlayRevisions = new Map(overlays.map((overlay) => [overlay.path, overlay.revision]));

	let revision = params.revision != null ? Promise.resolve(params.revision) : undefined;

	function getRevision(): Promise<Revision> {
		revision ??= resolveRef(storage, ref);

		return revision;
	}

	async function readAndParse(
		descriptor: AnyCollection | AnySingleton,
		path: string,
	): Promise<unknown> {
		const overlay = overlayRevisions.get(path);

		if (overlay != null) {
			const data = getPreviewData(descriptor, await storage.read(overlay, path));

			if (data !== undefined) {
				return addSectionIds(descriptor, data);
			}
		}

		const revision = await getRevision();
		const raw = await storage.read(revision, path);

		if (raw === undefined) {
			return undefined;
		}

		const result = v.safeParse(descriptor.schema, raw);

		if (!result.success) {
			throw new ContentValidationError({
				message: `Invalid content at "${path}" (revision ${revision}):\n${v.summarize(result.issues)}`,
				path,
				revision,
			});
		}

		return addSectionIds(descriptor, result.output);
	}

	async function readEntry<TName extends CollectionName<TConfig>>(
		name: TName,
		id: string,
	): Promise<CollectionEntry<TConfig, TName> | undefined> {
		/** Ids come from urls, so anything which is not a valid id is simply not found. */
		if (!v.is(EntryIdSchema, id)) {
			return undefined;
		}

		const collection = config.collections[name]!;
		const data = await readAndParse(collection, `${collection.path}/${id}`);

		if (data === undefined) {
			return undefined;
		}

		return { collection: name, id, data: data as InferStoredEntry<TConfig["collections"][TName]> };
	}

	const source: ContentSource<TConfig> = {
		async entry<TName extends CollectionName<TConfig>>(
			name: TName,
			id: string,
		): Promise<CollectionEntry<TConfig, TName> | undefined> {
			onRead?.([cacheTags.entry(name, id)]);

			return readEntry(name, id);
		},

		async entries<TName extends CollectionName<TConfig>>(
			name: TName,
			ids: ReadonlyArray<string>,
		): Promise<Array<CollectionEntry<TConfig, TName>>> {
			onRead?.(ids.map((id) => cacheTags.entry(name, id)));

			const entries = await Promise.all(ids.map((id) => readEntry(name, id)));

			return entries.filter((entry) => entry !== undefined);
		},

		async list<TName extends CollectionName<TConfig>>(
			name: TName,
		): Promise<Array<CollectionEntry<TConfig, TName>>> {
			onRead?.([cacheTags.collection(name)]);

			const collection = config.collections[name]!;
			const prefix = `${collection.path}/`;
			const overlaid = [...overlayRevisions.keys()]
				.filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
				.map((path) => path.slice(prefix.length));
			const ids = [
				...new Set([...(await storage.list(await getRevision(), collection.path)), ...overlaid]),
			];
			const entries = (await Promise.all(ids.map((id) => readEntry(name, id)))).filter(
				(entry) => entry !== undefined,
			);

			return sortEntries(collection, entries, (data, field) =>
				getFieldValue(collection, data, field),
			);
		},

		async singleton<TName extends SingletonName<TConfig>>(
			name: TName,
		): Promise<SingletonData<TConfig, TName> | undefined> {
			onRead?.([cacheTags.singleton(name)]);

			const singleton = config.singletons[name]!;

			return (await readAndParse(singleton, singleton.path)) as
				SingletonData<TConfig, TName> | undefined;
		},
	};

	return createReaderFromSource({ config, source, getMediaUrl });
}

/** What the rest of a reader is based on. */
export type ContentSource<TConfig extends Config> = Pick<
	Reader<TConfig>,
	"entries" | "entry" | "list" | "singleton"
>;

/** Adds what only depends on content which was read already, e.g. for a source which caches. */
export function createReaderFromSource<TConfig extends Config>(params: {
	config: TConfig;
	source: ContentSource<TConfig>;
	getMediaUrl: GetMediaUrl;
}): Reader<TConfig> {
	const { config, source, getMediaUrl } = params;

	const reader: Reader<TConfig> = {
		...source,

		resolveLinks(value) {
			/** Paths differ by locale. */
			if (getLocales(config).length > 0) {
				return Promise.reject(
					new Error("Links can only be resolved in a locale, use `withLocale()` of the reader."),
				);
			}

			return resolveEntryLinks(value, (name, id) =>
				getLinkPath(config, reader, getMediaUrl, { name, id }),
			);
		},

		withLocale(locale) {
			return createLocalizedReader(config, reader, getMediaUrl, locale);
		},
	};

	return reader;
}

async function getLinkPath<TConfig extends Config>(
	config: TConfig,
	reader: Reader<TConfig>,
	getMediaUrl: GetMediaUrl,
	link: { name: CollectionName<TConfig>; id: string },
	locale?: string,
): Promise<string | undefined> {
	const { name, id } = link;
	const collection = config.collections[name];
	const entry = collection != null ? await reader.entry(name, id) : undefined;

	if (entry == null) {
		return undefined;
	}

	return name === mediaCollectionName
		? getMediaUrl(id, entry.data as Pick<MediaEntryData, "key">)
		: getEntryPath(config, collection!, entry, locale);
}

function createLocalizedReader<TConfig extends Config>(
	config: TConfig,
	reader: Reader<TConfig>,
	getMediaUrl: GetMediaUrl,
	locale: string,
): LocalizedReader<TConfig> {
	/** Locales often come from urls, which have to be checked before - this would otherwise look like missing content. */
	if (!Object.hasOwn(config.locales, locale)) {
		throw new Error(
			`Unknown locale "${locale}". Configured are: ${getLocales(config).join(", ") || "none"}.`,
		);
	}

	type Item = TranslatedCollectionEntry<TConfig, CollectionName<TConfig>>;

	function localizeData(
		descriptor: Parameters<typeof localize>[0],
		data: unknown,
	): { isTranslated: boolean; locales: Array<string>; data: unknown } {
		const locales = getEntryLocales(config, descriptor, data);

		return {
			isTranslated: locales.includes(locale),
			locales,
			data: localize(descriptor, data, locale),
		};
	}

	function localizeEntry(entry: Entry): Item {
		const { collection, id, data } = entry;

		return {
			collection,
			id,
			...localizeData(config.collections[collection]!, data),
		} as unknown as Item;
	}

	function localizeEntries(
		entries: ReadonlyArray<Entry>,
		options: { includeUntranslated?: boolean } = {},
	): Array<Item> {
		const items = entries.map(localizeEntry);

		return options.includeUntranslated === true ? items : items.filter((item) => item.isTranslated);
	}

	return {
		async entry(name: CollectionName<TConfig>, id: string) {
			const entry = await reader.entry(name, id);

			return entry != null ? localizeEntry(entry) : undefined;
		},

		async entries(
			name: CollectionName<TConfig>,
			ids: ReadonlyArray<string>,
			options?: { includeUntranslated?: boolean },
		) {
			return localizeEntries(await reader.entries(name, ids), options);
		},

		async list(name: CollectionName<TConfig>, options?: { includeUntranslated?: boolean }) {
			const items = localizeEntries(await reader.list(name), options);

			/** Again, by the values in this locale. */
			return sortEntries(
				config.collections[name]!,
				items,
				(data, field) => (data as Record<string, unknown>)[field],
				locale,
			);
		},

		async singleton(name: SingletonName<TConfig>) {
			const singleton = config.singletons[name]!;
			const data: unknown = await reader.singleton(name);

			return data !== undefined ? localizeData(singleton, data) : undefined;
		},

		resolveLinks<TValue>(value: TValue) {
			return resolveEntryLinks(value, (name, id) => {
				return getLinkPath(config, reader, getMediaUrl, { name, id }, locale);
			});
		},
	} as LocalizedReader<TConfig>;
}

/** Names of locales are up to the app, so they may not be language tags. */
function createCollator(locale: string | undefined): Intl.Collator {
	try {
		return new Intl.Collator(locale);
	} catch {
		return new Intl.Collator();
	}
}

/** By the collection's `sort` option, and by id - or as they are, i.e. in the order of the storage, without it. */
function sortEntries<TEntry extends { id: string; data: unknown }>(
	collection: AnyCollection,
	entries: Array<TEntry>,
	getValue: (data: unknown, field: string) => unknown,
	locale?: string,
): Array<TEntry> {
	const { sort } = collection;

	if (sort == null) {
		return entries;
	}

	const direction = sort.direction === "asc" ? 1 : -1;
	const collator = createCollator(locale);

	return entries.toSorted((a, b) => {
		const order = compare(
			getValue(a.data, sort.field),
			getValue(b.data, sort.field),
			direction,
			collator,
		);

		return order === 0 ? a.id.localeCompare(b.id) : order;
	});
}

/** Missing values sort last, regardless of direction. */
function compare(a: unknown, b: unknown, direction: 1 | -1, collator: Intl.Collator): number {
	if (a == null || b == null) {
		return a == null ? (b == null ? 0 : 1) : -1;
	}

	if (typeof a === "number" && typeof b === "number") {
		return (a - b) * direction;
	}

	if (typeof a === "string" && typeof b === "string") {
		return collator.compare(a, b) * direction;
	}

	if (typeof a === "boolean" && typeof b === "boolean") {
		return (Number(a) - Number(b)) * direction;
	}

	return 0;
}
