import * as v from "valibot";

import { getSafeReturnTo } from "../auth/return-to.ts";
import type { Session } from "../auth/sessions.ts";
import { canPublish } from "../auth/types.ts";
import type { Cms } from "../cms.ts";
import {
	type MediaEntryData,
	getMediaLabel,
	mediaCollectionName,
} from "../shared/media-collection.ts";
import { EntryIdSchema } from "../schema/index.ts";
import { getPreviewUrl } from "../schema/preview.ts";
import { isTranslatable } from "../schema/translations.ts";
import type { Brand } from "./shared/options.ts";
import { getEntryUrl } from "./shared/urls.ts";
import type {
	CollectionProps,
	DashboardProps,
	EditorProps,
	LoginProps,
	MediaEntryProps,
	MediaLibraryProps,
	PageTitle,
	SignInError,
} from "./page-props.ts";
import {
	type ReviewSummary,
	getReviewSummary,
	getCollection,
	getEntryLabel,
	getLatestRevision,
	getSingleton,
	listEntrySummaries,
	listMediaOptions,
	describeUsages,
	loadReferenceOptions,
} from "../summaries.ts";

/**
 * Loads the data for each page of the admin ui, independent of the framework. All props are serialisable, so that they
 * can be passed to components which run in the browser.
 *
 * Pages include drafts, so only signed-in users can load them: without a session, the result is a redirect to the
 * sign-in page. This does not rely on the proxy, or middleware, which only redirect earlier.
 */

export type PageResult<TProps> =
	| { type: "not-found" }
	| { type: "ok"; title: PageTitle; props: TProps }
	| { type: "redirect"; location: string };

type NotFound = Extract<PageResult<never>, { type: "not-found" }>;
type Redirect = Extract<PageResult<never>, { type: "redirect" }>;

const notFound: NotFound = { type: "not-found" };

function redirect(location: string): Redirect {
	return { type: "redirect", location };
}

/** Returns to `path` afterwards. */
function redirectToLogin(path: string): Redirect {
	return redirect(`/admin/login?returnTo=${encodeURIComponent(path)}`);
}

const signInErrors: ReadonlySet<string> = new Set<SignInError>(["denied", "failed", "forbidden"]);

export function loadLogin(
	cms: Cms,
	session: Session | undefined,
	params: { brand: Brand; searchParams: URLSearchParams },
): PageResult<LoginProps> {
	const { brand, searchParams } = params;

	const returnTo = getSafeReturnTo(searchParams.get("returnTo"));

	if (session != null) {
		return redirect(returnTo);
	}

	const error = searchParams.get("error") ?? "";

	return {
		type: "ok",
		title: { page: "login" },
		props: {
			brand,
			href: `/api/cms/auth/login?returnTo=${encodeURIComponent(returnTo)}`,
			providerLabel: cms.getAuth().provider.label,
			error: signInErrors.has(error) ? (error as SignInError) : undefined,
		},
	};
}

/** What editors have to act on goes first. */
const reviewOrder: ReadonlyArray<ReviewSummary["status"] | undefined> = [
	"requested",
	"approved",
	"changes-requested",
	undefined,
];

function getReviewOrder(review: ReviewSummary | undefined): number {
	return reviewOrder.indexOf(review?.status);
}

export async function loadDashboard(
	cms: Cms,
	session: Session | undefined,
): Promise<PageResult<DashboardProps>> {
	if (session == null) {
		return redirectToLogin("/admin");
	}

	const [revision, allDrafts] = await Promise.all([getLatestRevision(cms), cms.drafts.list()]);

	const collections = await Promise.all(
		Object.entries(cms.config.collections).map(async ([name, collection]) => {
			const ids = await cms.storage.list(revision, collection.path);

			return {
				name,
				href: name === mediaCollectionName ? "/admin/media" : `/admin/collections/${name}`,
				label: collection.label,
				count: ids.length,
			};
		}),
	);

	const singletons = Object.entries(cms.config.singletons).map(([name, singleton]) => {
		return { name, label: singleton.label };
	});

	const drafts = (
		await Promise.all(
			allDrafts.map(async (draft) => {
				const [data, review] = await Promise.all([
					cms.storage.read(draft.revision, draft.path),
					cms.drafts.getReview(draft),
				]);

				if (draft.target.kind === "singleton") {
					return {
						target: draft.target,
						revision: draft.revision,
						href: getEntryUrl(draft.target),
						label: getSingleton(cms, draft.target.singleton)?.label ?? draft.target.singleton,
						section: undefined,
						review: getReviewSummary(review),
					};
				}

				/** Drafts of collections which are not configured are not listed. */
				const collection = cms.config.collections[draft.target.collection]!;

				return {
					target: draft.target,
					revision: draft.revision,
					href: getEntryUrl(draft.target),
					label:
						draft.target.collection === mediaCollectionName && data != null
							? getMediaLabel(data as MediaEntryData)
							: getEntryLabel(collection, draft.target.id, data),
					section: collection.label,
					review: getReviewSummary(review),
				};
			}),
		)
	).toSorted((a, b) => getReviewOrder(a.review) - getReviewOrder(b.review));

	return {
		type: "ok",
		title: { page: "dashboard" },
		props: {
			collections,
			singletons,
			drafts,
			previewUrl: getPreviewUrl(cms.config, "/"),
		},
	};
}

export async function loadCollection(
	cms: Cms,
	session: Session | undefined,
	params: {
		collection: string;
		/** From the url, so it may be anything. */
		locale?: string | null;
	},
): Promise<PageResult<CollectionProps>> {
	const { collection: name } = params;

	if (session == null) {
		return redirectToLogin(`/admin/collections/${name}`);
	}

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
		isTranslatable(collection) && params.locale != null && Object.hasOwn(locales, params.locale)
			? params.locale
			: undefined;

	const [revision, drafts] = await Promise.all([getLatestRevision(cms), cms.drafts.list()]);
	const entries = await listEntrySummaries(cms, name, collection, revision, drafts, locale);

	return {
		type: "ok",
		title: { page: "content", label: collection.label },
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
	session: Session | undefined,
	params: { collection: string },
): Promise<PageResult<EditorProps>> {
	const { collection: name } = params;

	if (session == null) {
		return redirectToLogin(`/admin/collections/${name}/new`);
	}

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
		title: { page: "new-entry", label: collection.label },
		props: {
			target: { kind: "collection", collection: name },
			revision,
			/** Created in the browser, because defaults can depend on the timezone. */
			initialData: undefined,
			hasDraft: false,
			isPublished: false,
			publishedData: undefined,
			hasDeployments: cms.deployments != null,
			canPublish: canPublish(session),
			referenceOptions: await loadReferenceOptions(cms, collection.storedFields, revision),
		},
	};
}

export async function loadEntry(
	cms: Cms,
	session: Session | undefined,
	params: { collection: string; id: string },
): Promise<PageResult<EditorProps>> {
	const { collection: name, id } = params;

	if (session == null) {
		return redirectToLogin(`/admin/collections/${name}/entries/${id}`);
	}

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
		title: { page: "content", label: collection.label },
		props: {
			target,
			revision: draft?.revision ?? published.revision,
			initialData: draft?.data ?? published.data,
			hasDraft: draft != null,
			isPublished: published.data !== undefined,
			publishedData: published.data,
			hasHistory: cms.storage.listVersions != null,
			hasDeployments: cms.deployments != null,
			canPublish: canPublish(session),
			review: getReviewSummary(draft?.review),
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
	session: Session | undefined,
	params: { singleton: string },
): Promise<PageResult<EditorProps>> {
	const { singleton: name } = params;

	if (session == null) {
		return redirectToLogin(`/admin/singletons/${name}`);
	}

	const singleton = getSingleton(cms, name);

	if (singleton == null) {
		return notFound;
	}

	const target = { kind: "singleton", singleton: name } as const;
	const { published, draft } = await cms.drafts.load(target);

	return {
		type: "ok",
		title: { page: "content", label: singleton.label },
		props: {
			target,
			revision: draft?.revision ?? published.revision,
			initialData: draft?.data ?? published.data,
			hasDraft: draft != null,
			isPublished: published.data !== undefined,
			publishedData: published.data,
			hasHistory: cms.storage.listVersions != null,
			hasDeployments: cms.deployments != null,
			canPublish: canPublish(session),
			review: getReviewSummary(draft?.review),
			referenceOptions: await loadReferenceOptions(cms, singleton.storedFields, published.revision),
		},
	};
}

export async function loadMediaLibrary(
	cms: Cms,
	session: Session | undefined,
): Promise<PageResult<MediaLibraryProps>> {
	if (session == null) {
		return redirectToLogin("/admin/media");
	}

	const media = await listMediaOptions(cms, await getLatestRevision(cms));

	return {
		type: "ok",
		title: { page: "media" },
		props: {
			media,
		},
	};
}

export async function loadMediaEntry(
	cms: Cms,
	session: Session | undefined,
	params: { id: string },
): Promise<PageResult<MediaEntryProps>> {
	const { id } = params;

	if (session == null) {
		return redirectToLogin(`/admin/media/${id}`);
	}

	if (!v.is(EntryIdSchema, id)) {
		return notFound;
	}

	const target = { kind: "collection", collection: mediaCollectionName, id } as const;
	const { published, draft } = await cms.drafts.load(target);
	const data = (draft?.data ?? published.data) as MediaEntryData | undefined;
	/** The file cannot be edited, so it is never the one of a draft. */
	const file = (published.data ?? data) as MediaEntryData | undefined;

	if (data == null || file == null) {
		return notFound;
	}

	const usages = await describeUsages(cms, await cms.getMedia().findUsages(id));

	return {
		type: "ok",
		title: { page: "content", label: getMediaLabel(data) },
		props: {
			details: {
				contentType: file.contentType,
				fileUrl: cms.getMediaUrl(id, file),
				imageUrl: file.contentType.startsWith("image/")
					? cms.getImageUrl(id, file, { width: 640 })
					: undefined,
				width: file.width,
				height: file.height,
				usages,
			},
			editor: {
				target,
				revision: draft?.revision ?? published.revision,
				initialData: data,
				hasDraft: draft != null,
				isPublished: published.data !== undefined,
				publishedData: published.data,
				hasHistory: cms.storage.listVersions != null,
				hasDeployments: cms.deployments != null,
				canPublish: canPublish(session),
				review: getReviewSummary(draft?.review),
				referenceOptions: {},
				listUrl: "/admin/media",
			},
		},
	};
}
