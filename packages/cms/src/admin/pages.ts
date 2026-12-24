import * as v from "valibot";

import { getSafeReturnTo } from "../auth/return-to.ts";
import { type Session, canPublish } from "../auth/sessions.ts";
import type { Cms } from "../cms.ts";
import { type MediaEntryData, mediaCollectionName } from "../media/collection.ts";
import { EntryIdSchema } from "../schema/index.ts";
import { getEntryLocales, isTranslatable } from "../schema/translations.ts";
import type { EntryEditorProps } from "./components/entry-editor.tsx";
import type { Brand } from "./options.ts";
import {
	type ReferenceOption,
	getCollection,
	getEntryLabel,
	getLatestRevision,
	getSingleton,
	listEntrySummaries,
	listMediaOptions,
	loadReferenceOptions,
} from "./server.ts";
import type { CollectionViewProps } from "./views/collection.tsx";
import type { DashboardViewProps } from "./views/dashboard.tsx";
import type { LoginViewProps } from "./views/login.tsx";
import type { MediaDetailsProps } from "./views/media-details.tsx";

/**
 * Loads the data for each page of the admin ui, independent of the framework. All props are serialisable, so that they
 * can be passed to components which run in the browser.
 */

export type PageResult<TProps> =
	| { type: "not-found" }
	| { type: "ok"; title: string; props: TProps }
	| { type: "redirect"; location: string };

/** The config is not serialisable, so it is up to the framework to import it in the browser. */
export type EditorProps = Omit<EntryEditorProps, "config">;

type NotFound = Extract<PageResult<never>, { type: "not-found" }>;
type Redirect = Extract<PageResult<never>, { type: "redirect" }>;

/** On the server, since the browser may be in another time zone, and render something else when hydrating. */
function formatDate(value: string): string {
	return new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

const notFound: NotFound = { type: "not-found" };

function redirect(location: string): Redirect {
	return { type: "redirect", location };
}

const signInErrors: Readonly<Record<string, string>> = {
	denied: "Sign-in was cancelled.",
	failed: "Sign-in failed. Please try again.",
	forbidden: "Your account is not allowed to edit content. Ask a maintainer for access.",
};

export function loadLogin(
	cms: Cms,
	params: { brand: Brand; searchParams: URLSearchParams; session: Session | undefined },
): PageResult<LoginViewProps> {
	const { brand, searchParams, session } = params;

	const returnTo = getSafeReturnTo(searchParams.get("returnTo"));

	if (session != null) {
		return redirect(returnTo);
	}

	const error = searchParams.get("error") ?? "";

	return {
		type: "ok",
		title: "Sign in",
		props: {
			brand,
			href: `/api/cms/auth/login?returnTo=${encodeURIComponent(returnTo)}`,
			providerLabel: cms.getAuth().provider.label,
			error: Object.hasOwn(signInErrors, error) ? signInErrors[error] : undefined,
		},
	};
}

export async function loadDashboard(cms: Cms): Promise<PageResult<DashboardViewProps>> {
	const revision = await getLatestRevision(cms);
	const allDrafts = await cms.drafts.list();

	const collections = await Promise.all(
		Object.entries(cms.config.collections).map(async ([name, collection]) => {
			const entries = await listEntrySummaries(cms, name, collection, revision, []);

			return {
				name,
				href: name === mediaCollectionName ? "/admin/media" : `/admin/collections/${name}`,
				label: collection.label,
				count: entries.length,
			};
		}),
	);

	const singletons = Object.entries(cms.config.singletons).map(([name, singleton]) => {
		return { name, label: singleton.label };
	});

	/** Drafts which are ready for review first, so that editors find them. */
	const drafts = (
		await Promise.all(
			allDrafts.map(async (draft) => {
				const [data, reviewRequest] = await Promise.all([
					cms.storage.read(draft.revision, draft.path),
					cms.drafts.getReviewRequest(draft.revision),
				]);

				if (draft.target.kind === "singleton") {
					return {
						href: `/admin/singletons/${draft.target.singleton}`,
						label: getSingleton(cms, draft.target.singleton)?.label ?? draft.target.singleton,
						section: "Site",
						reviewRequest,
					};
				}

				/** Drafts of collections which are not configured are not listed. */
				const collection = cms.config.collections[draft.target.collection]!;
				const base =
					draft.target.collection === mediaCollectionName
						? "/admin/media"
						: `/admin/collections/${draft.target.collection}/entries`;

				return {
					href: `${base}/${draft.target.id}`,
					label: getEntryLabel(collection, draft.target.id, data),
					section: collection.label,
					reviewRequest,
				};
			}),
		)
	).toSorted((a, b) => Number(b.reviewRequest != null) - Number(a.reviewRequest != null));

	return {
		type: "ok",
		title: "Dashboard",
		props: {
			collections,
			singletons,
			drafts: drafts.map(({ reviewRequest, ...draft }) => {
				return {
					...draft,
					review:
						reviewRequest != null
							? {
									requestedBy: reviewRequest.requestedBy.name,
									requestedAt: formatDate(reviewRequest.requestedAt),
								}
							: undefined,
				};
			}),
		},
	};
}

export async function loadCollection(
	cms: Cms,
	name: string,
	options: {
		/** From the url, so it may be anything. */
		locale?: string | null;
	} = {},
): Promise<PageResult<CollectionViewProps>> {
	const collection = getCollection(cms, name);

	if (collection == null) {
		return notFound;
	}

	/** Media is managed in the media library, and created by uploading. */
	if (name === mediaCollectionName) {
		return redirect("/admin/media");
	}

	const { locales } = cms.config;
	const locale =
		isTranslatable(collection) && options.locale != null && Object.hasOwn(locales, options.locale)
			? options.locale
			: undefined;

	const entries = await listEntrySummaries(
		cms,
		name,
		collection,
		await getLatestRevision(cms),
		await cms.drafts.list(),
		locale,
	);

	return {
		type: "ok",
		title: collection.label,
		props: {
			name,
			label: collection.label,
			entries,
			languages: isTranslatable(collection)
				? Object.entries(locales).map(([id, { label }]) => {
						return { id, label, isSelected: id === locale };
					})
				: [],
		},
	};
}

export async function loadNewEntry(
	cms: Cms,
	name: string,
	session: Session | undefined,
): Promise<PageResult<EditorProps>> {
	const collection = getCollection(cms, name);

	if (collection == null) {
		return notFound;
	}

	if (name === mediaCollectionName) {
		return redirect("/admin/media");
	}

	const revision = await getLatestRevision(cms);

	return {
		type: "ok",
		title: `New ${collection.label}`,
		props: {
			target: { kind: "collection", collection: name },
			revision,
			initialData: collection.defaultValue(),
			hasDraft: false,
			isPublished: false,
			publishedLocales: [],
			canPublish: canPublish(session),
			isReviewRequested: false,
			referenceOptions: await loadReferenceOptions(cms, collection.storedFields, revision),
		},
	};
}

export async function loadEntry(
	cms: Cms,
	params: { collection: string; id: string },
	session: Session | undefined,
): Promise<PageResult<EditorProps>> {
	const { collection: name, id } = params;
	const collection = getCollection(cms, name);

	if (collection == null || !v.is(EntryIdSchema, id)) {
		return notFound;
	}

	if (name === mediaCollectionName) {
		return redirect(`/admin/media/${id}`);
	}

	const target = { kind: "collection", collection: name, id } as const;
	const { published, draft } = await cms.drafts.load(target);

	if (published.data === undefined && draft?.data === undefined) {
		return notFound;
	}

	return {
		type: "ok",
		title: collection.label,
		props: {
			target,
			revision: draft?.revision ?? published.revision,
			initialData: draft?.data ?? published.data,
			hasDraft: draft != null,
			isPublished: published.data !== undefined,
			publishedLocales: getEntryLocales(cms.config, collection, published.data),
			canPublish: canPublish(session),
			isReviewRequested: draft?.reviewRequest != null,
			referenceOptions: await loadReferenceOptions(
				cms,
				collection.storedFields,
				published.revision,
			),
		},
	};
}

export async function loadSingleton(
	cms: Cms,
	name: string,
	session: Session | undefined,
): Promise<PageResult<EditorProps>> {
	const singleton = getSingleton(cms, name);

	if (singleton == null) {
		return notFound;
	}

	const target = { kind: "singleton", singleton: name } as const;
	const { published, draft } = await cms.drafts.load(target);

	return {
		type: "ok",
		title: singleton.label,
		props: {
			target,
			revision: draft?.revision ?? published.revision,
			initialData: draft?.data ?? published.data ?? singleton.defaultValue(),
			hasDraft: draft != null,
			isPublished: published.data !== undefined,
			publishedLocales: getEntryLocales(cms.config, singleton, published.data),
			canPublish: canPublish(session),
			isReviewRequested: draft?.reviewRequest != null,
			referenceOptions: await loadReferenceOptions(cms, singleton.storedFields, published.revision),
		},
	};
}

export async function loadMediaLibrary(
	cms: Cms,
): Promise<PageResult<{ description: string; media: Array<ReferenceOption> }>> {
	const media = await listMediaOptions(cms, await getLatestRevision(cms));

	return {
		type: "ok",
		title: "Media library",
		props: {
			description: `${String(media.length)} ${media.length === 1 ? "file" : "files"}`,
			media,
		},
	};
}

export async function loadMediaEntry(
	cms: Cms,
	id: string,
	session: Session | undefined,
): Promise<PageResult<{ details: MediaDetailsProps; editor: EditorProps }>> {
	if (!v.is(EntryIdSchema, id)) {
		return notFound;
	}

	const target = { kind: "collection", collection: mediaCollectionName, id } as const;
	const { published, draft } = await cms.drafts.load(target);
	const data = (draft?.data ?? published.data) as MediaEntryData | undefined;

	if (data == null) {
		return notFound;
	}

	const usages = await Promise.all(
		(await cms.getMedia().findUsages(id)).map(async (usage) => {
			if (usage.target.kind === "singleton") {
				return {
					isDraft: usage.isDraft,
					href: `/admin/singletons/${usage.target.singleton}`,
					label: usage.target.singleton,
				};
			}

			const collection = getCollection(cms, usage.target.collection)!;
			const entry = await cms.storage.read(
				published.revision,
				`${collection.path}/${usage.target.id}`,
			);

			return {
				isDraft: usage.isDraft,
				href: `/admin/collections/${usage.target.collection}/entries/${usage.target.id}`,
				label: `${collection.label}: ${getEntryLabel(collection, usage.target.id, entry)}`,
			};
		}),
	);

	return {
		type: "ok",
		title: data.filename,
		props: {
			details: {
				contentType: data.contentType,
				fileUrl: cms.getMediaUrl(id, data),
				imageUrl: data.contentType.startsWith("image/")
					? cms.getImageUrl(id, data, { width: 640 })
					: undefined,
				width: data.width,
				height: data.height,
				usages,
			},
			editor: {
				target,
				revision: draft?.revision ?? published.revision,
				initialData: data,
				hasDraft: draft != null,
				isPublished: published.data !== undefined,
				publishedLocales: getEntryLocales(
					cms.config,
					cms.config.collections[mediaCollectionName]!,
					published.data,
				),
				canPublish: canPublish(session),
				isReviewRequested: draft?.reviewRequest != null,
				referenceOptions: {},
				listUrl: "/admin/media",
			},
		},
	};
}
