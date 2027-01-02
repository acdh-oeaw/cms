import * as v from "valibot";

import type { Actor } from "./auth/types.ts";
import type { Cms } from "./cms.ts";
import { type Comment, canRemoveComment } from "./comments.ts";
import type { Draft, Review } from "./drafts.ts";
import {
	type MediaEntryData,
	getMediaLabel,
	mediaCollectionName,
} from "./shared/media-collection.ts";
import type { AnyCollection, AnySingleton } from "./schema/config.ts";
import { type Fields, isReferenceField } from "./schema/fields.ts";
import { forEachField } from "./schema/index.ts";
import type { RichTextField } from "./schema/rich-text.ts";
import { getEntryLocales, getFieldValue, isTranslatable } from "./schema/translations.ts";
import { type Revision, type Version, resolvePublished } from "./storage/types.ts";
import { type EntryTarget, getTargetKey } from "./target.ts";
import type { EntryUsage } from "./usages.ts";

/**
 * What lists, pickers, and the api show of entries. These read raw, unvalidated data - unlike the reader - so that entries which
 * do not match the schema, e.g. after a manual edit or a schema change, can still be listed and fixed.
 */

export interface EntrySummary {
	id: string;
	label: string;
	isValid: boolean;
	/** `published` without, `changed` with unpublished changes in a draft, `draft` if only a draft exists. */
	status: "changed" | "draft" | "published";
	/** Labels of the locales the entry is not translated to. Empty for collections without translated fields. */
	missingTranslations: Array<string>;
}

/** A review for display: without email addresses. */
export interface ReviewSummary {
	/** `requested` until an editor decides, and again when the draft changes after it was approved. */
	status: Review["status"];
	requestedBy: string;
	/** An iso date-time. */
	requestedAt: string;
	/** Who approved the draft, or requested changes, and when. */
	decidedBy?: string;
	decidedAt?: string;
	/** What to change. */
	note?: string;
}

export function getReviewSummary(review: Review | undefined): ReviewSummary | undefined {
	if (review == null) {
		return undefined;
	}

	const { status, requestedBy, requestedAt } = review;
	const summary = { status, requestedBy: requestedBy.name, requestedAt };

	switch (review.status) {
		case "approved": {
			const { by, at } = review.decision;

			return { ...summary, decidedBy: by.name, decidedAt: at };
		}

		case "changes-requested": {
			const { by, at, note } = review.decision;

			return { ...summary, decidedBy: by.name, decidedAt: at, note };
		}

		case "requested": {
			return summary;
		}
	}
}

/** A comment for display: without email addresses. */
export interface CommentSummary {
	id: string;
	text: string;
	/** What it is about, see `getCommentFields()`. The whole entry without it. */
	field?: string;
	author: string;
	/** An iso date-time. */
	at: string;
	/** Only if it was resolved: by whom, and when. */
	resolvedBy?: string;
	resolvedAt?: string;
	/** Whether the user may delete it. */
	canRemove: boolean;
}

export function getCommentSummary(comment: Comment, actor: Actor): CommentSummary {
	const { id, text, field, author, at, resolved } = comment;

	return {
		id,
		text,
		field,
		author: author.name,
		at,
		resolvedBy: resolved?.by.name,
		resolvedAt: resolved?.at,
		canRemove: canRemoveComment(comment, actor),
	};
}

/** A published version for display: without email addresses. */
export interface VersionSummary {
	revision: string;
	author: string;
	/** An iso date-time. */
	at: string;
}

export function getVersionSummary({ revision, author, at }: Version): VersionSummary {
	return { revision, author: author.name, at };
}

export interface ReferenceOption {
	id: string;
	label: string;
	/** For media: a small preview, for images. */
	thumbnailUrl?: string;
	contentType?: string;
	/** For media: what the search finds it by, besides the label. */
	keywords?: string;
	/** For media: the original file, and its size in pixels, for images. */
	url?: string;
	width?: number;
	height?: number;
}

export function getCollection(cms: Cms, name: string | undefined): AnyCollection | undefined {
	return name != null && Object.hasOwn(cms.config.collections, name)
		? cms.config.collections[name]
		: undefined;
}

export function getSingleton(cms: Cms, name: string | undefined): AnySingleton | undefined {
	return name != null && Object.hasOwn(cms.config.singletons, name)
		? cms.config.singletons[name]
		: undefined;
}

export function getLatestRevision(cms: Cms): Promise<Revision> {
	return resolvePublished(cms.storage);
}

export function getEntryLabel(
	collection: AnyCollection,
	id: string,
	data: unknown,
	locale?: string,
): string {
	const value = getFieldValue(collection, data, collection.slug.from, locale);

	return typeof value === "string" && value.trim() !== "" ? value : id;
}

function getMissingTranslations(cms: Cms, collection: AnyCollection, data: unknown): Array<string> {
	if (!isTranslatable(collection)) {
		return [];
	}

	const translated = new Set(getEntryLocales(cms.config, collection, data));

	return Object.entries(cms.config.locales)
		.filter(([locale]) => !translated.has(locale))
		.map(([, { label }]) => label);
}

/** Published entries, and entries which only exist as drafts. Labels and validity are those of the latest version. */
export async function listEntrySummaries(
	cms: Cms,
	name: string,
	collection: AnyCollection,
	revision: Revision,
	drafts: ReadonlyArray<Draft>,
	/** Prefers labels in this locale. */
	locale?: string,
): Promise<Array<EntrySummary>> {
	const ids = await cms.storage.list(revision, collection.path);

	const draftRevisions = new Map<string, Revision>();

	for (const draft of drafts) {
		if (draft.target.kind === "collection" && draft.target.collection === name) {
			draftRevisions.set(draft.target.id, draft.revision);
		}
	}

	const published = new Set(ids);

	const summaries: Array<EntrySummary> = await Promise.all(
		[...new Set([...ids, ...draftRevisions.keys()])].map(async (id) => {
			const draftRevision = draftRevisions.get(id);
			const data = await cms.storage.read(draftRevision ?? revision, `${collection.path}/${id}`);
			const status = draftRevision == null ? "published" : published.has(id) ? "changed" : "draft";

			return {
				id,
				label: getEntryLabel(collection, id, data, locale),
				isValid: v.is(collection.schema, data),
				status,
				missingTranslations: getMissingTranslations(cms, collection, data),
			};
		}),
	);

	return summaries.toSorted((a, b) => a.label.localeCompare(b.label));
}

export interface UsageSummary {
	/** The admin ui knows where it is edited, see `getEntryUrl()`. */
	target: EntryTarget;
	label: string;
	/** Only used in the draft of the entry. */
	isDraft: boolean;
}

/** For display: one item per entry, however often it uses the other one. */
export async function describeUsages(
	cms: Cms,
	usages: ReadonlyArray<EntryUsage>,
): Promise<Array<UsageSummary>> {
	const published = new Set(
		usages.filter((usage) => !usage.isDraft).map((usage) => getTargetKey(usage.target)),
	);
	const targets = new Map(usages.map((usage) => [getTargetKey(usage.target), usage.target]));

	const summaries = await Promise.all(
		[...targets].map(async ([key, target]): Promise<UsageSummary> => {
			const isDraft = !published.has(key);

			if (target.kind === "singleton") {
				return {
					target,
					isDraft,
					label: cms.config.singletons[target.singleton]!.label,
				};
			}

			const collection = cms.config.collections[target.collection]!;
			const entry = await cms.drafts.load(target);

			return {
				target,
				isDraft,
				label: `${collection.label}: ${getEntryLabel(collection, target.id, entry.published.data ?? entry.draft?.data)}`,
			};
		}),
	);

	return summaries.toSorted((a, b) => a.label.localeCompare(b.label));
}

/** Options for every collection referenced by `fields`, including references nested in objects, arrays, and blocks. */
export async function loadReferenceOptions(
	cms: Cms,
	fields: Fields,
	revision: Revision,
): Promise<Record<string, Array<ReferenceOption>>> {
	const names = new Set<string>();

	forEachField(fields, (field) => {
		if (isReferenceField(field)) {
			names.add(field.collection);
		}

		if (field.kind === "richText") {
			for (const name of (field as RichTextField).linkCollections) {
				names.add(name);
			}
		}
	});

	const entries = await Promise.all(
		[...names].map(async (name) => {
			if (name === mediaCollectionName) {
				return [name, await listMediaOptions(cms, revision)] as const;
			}

			const summaries = await listEntrySummaries(
				cms,
				name,
				cms.config.collections[name]!,
				revision,
				[],
			);

			return [
				name,
				summaries.map(({ id, label }) => {
					return { id, label };
				}),
			] as const;
		}),
	);

	return Object.fromEntries(entries);
}

/** In all languages, if the media collection is translated. */
function getMediaKeywords(data: MediaEntryData): string {
	const { translations = {} } = data as {
		translations?: Record<string, Partial<MediaEntryData>>;
	};

	return [
		data.filename,
		...[data, ...Object.values(translations)].flatMap(({ alt, caption, credit }) => [
			alt,
			caption,
			credit,
		]),
	]
		.filter((text) => text != null && text !== "")
		.join(" ");
}

function toMediaOption(cms: Cms, id: string, data: MediaEntryData): ReferenceOption {
	return {
		id,
		label: getMediaLabel(data),
		keywords: getMediaKeywords(data),
		contentType: data.contentType,
		thumbnailUrl: data.contentType.startsWith("image/")
			? cms.getImageUrl(id, data, { width: 320, height: 320, resize: "fit" })
			: undefined,
		url: cms.getMediaUrl(id, data),
		width: data.width,
		height: data.height,
	};
}

/** All media entries, as options for media pickers and the media library. */
export async function listMediaOptions(
	cms: Cms,
	revision: Revision,
): Promise<Array<ReferenceOption>> {
	const { path } = cms.config.collections[mediaCollectionName]!;
	const ids = await cms.storage.list(revision, path);

	const options = await Promise.all(
		ids.map(async (id) => {
			const data = (await cms.storage.read(revision, `${path}/${id}`)) as
				MediaEntryData | undefined;

			return data != null ? toMediaOption(cms, id, data) : undefined;
		}),
	);

	return options
		.filter((option) => option != null)
		.toSorted((a, b) => a.label.localeCompare(b.label));
}

export async function getMediaOption(
	cms: Cms,
	id: string,
	revision: Revision,
): Promise<ReferenceOption | undefined> {
	const data = (await cms.storage.read(
		revision,
		`${cms.config.collections[mediaCollectionName]!.path}/${id}`,
	)) as MediaEntryData | undefined;

	return data != null ? toMediaOption(cms, id, data) : undefined;
}
